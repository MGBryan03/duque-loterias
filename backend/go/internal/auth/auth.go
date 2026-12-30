// Package auth valida JWTs emitidos pelo provedor de identidade e traduz
// papéis/escopos das claims em autorização para os handlers HTTP.
//
// A validação é fail closed: sem fonte de chave configurada (JWKS ou segredo
// HMAC de servidor), com assinatura inválida, token expirado ou claims
// obrigatórias ausentes, a requisição é recusada. Nenhum algoritmo "none" é
// aceito e o algoritmo precisa casar com o tipo de chave configurado, o que
// impede confusão de algoritmo (ex.: usar a chave pública RSA como HMAC).
//
// Somente claims assinadas de nível superior e de app_metadata (controlado
// pelo servidor no provedor) são consideradas para autorização.
// user_metadata é editável pelo próprio usuário e nunca é confiável aqui.
package auth

import (
	"bytes"
	"context"
	"crypto"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/hmac"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"hash"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

// Escopos reconhecidos pelos handlers sensíveis.
const (
	ScopeTicketsCreate      = "tickets:create"
	ScopeDrawsLock          = "draws:lock"
	ScopeDrawsExecute       = "draws:execute"
	ScopeTerminalsHeartbeat = "terminals:heartbeat"
)

// Papéis da aplicação (mesmos valores do enum app_role no banco).
const (
	RoleSuperAdmin = "SUPER_ADMIN"
	RoleAdmin      = "ADMIN"
	RoleOperator   = "OPERATOR"
	RoleRetailer   = "RETAILER"
	RoleAuditor    = "AUDITOR"
	RoleUser       = "USER"
)

var knownRoles = map[string]bool{
	RoleSuperAdmin: true,
	RoleAdmin:      true,
	RoleOperator:   true,
	RoleRetailer:   true,
	RoleAuditor:    true,
	RoleUser:       true,
}

// roleScopes define o que cada papel pode fazer quando o provedor não emite
// escopos explícitos. AUDITOR e USER não têm escrita alguma.
var roleScopes = map[string][]string{
	RoleSuperAdmin: {ScopeTicketsCreate, ScopeDrawsLock, ScopeDrawsExecute, ScopeTerminalsHeartbeat},
	RoleAdmin:      {ScopeTicketsCreate, ScopeDrawsLock, ScopeDrawsExecute, ScopeTerminalsHeartbeat},
	RoleOperator:   {ScopeTicketsCreate, ScopeTerminalsHeartbeat},
	RoleRetailer:   {ScopeTicketsCreate, ScopeTerminalsHeartbeat},
	RoleAuditor:    {},
	RoleUser:       {},
}

// Claims é o resultado autenticado e autorizado de um JWT válido.
type Claims struct {
	Subject     string
	Email       string
	Issuer      string
	Audience    []string
	Roles       []string
	Scopes      []string // escopos explícitos + derivados dos papéis
	TerminalIDs []string
	ExpiresAt   time.Time
}

func (c Claims) HasRole(roles ...string) bool {
	for _, want := range roles {
		for _, have := range c.Roles {
			if have == want {
				return true
			}
		}
	}
	return false
}

func (c Claims) IsAdmin() bool { return c.HasRole(RoleSuperAdmin, RoleAdmin) }

func (c Claims) HasScope(scope string) bool {
	for _, have := range c.Scopes {
		if have == scope {
			return true
		}
	}
	return false
}

// AllowsTerminal impõe o vínculo de terminal: administradores atuam em
// qualquer terminal; os demais só nos terminais listados nas claims
// (terminal_id/terminal_ids). Sem vínculo, o acesso é negado (fail closed),
// portanto o provedor precisa emitir o vínculo para operadores/revendas.
func (c Claims) AllowsTerminal(terminalID string) bool {
	if c.IsAdmin() {
		return terminalID != ""
	}
	if terminalID == "" {
		return false
	}
	for _, id := range c.TerminalIDs {
		if id == terminalID {
			return true
		}
	}
	return false
}

// Config configura o verificador. Exatamente uma fonte de chave deve ser
// informada: JWKSURL (RS256/ES256/EdDSA etc.) ou HMACSecret (HS256/384/512,
// somente segredo de servidor, nunca embarcado em cliente).
type Config struct {
	JWKSURL    string
	HMACSecret []byte
	// Issuer e Audience, quando não vazios, precisam casar com iss/aud.
	Issuer   string
	Audience string
	// Leeway é a tolerância de relógio para exp/nbf/iat.
	Leeway time.Duration
	// JWKSCacheTTL é por quanto tempo as chaves JWKS ficam em cache.
	JWKSCacheTTL time.Duration
	// JWKSMinRefresh limita a frequência de buscas ao JWKS (kid desconhecido).
	JWKSMinRefresh time.Duration
	HTTPClient     *http.Client
	Now            func() time.Time
	// SoleAdminEmail é o único e-mail administrador deste ambiente
	// (allowlist configurável). Obrigatório: sem ele, ninguém é admin
	// e o verificador nem é construído (fail closed).
	SoleAdminEmail string
}

type Verifier struct {
	cfg Config

	mu          sync.Mutex
	keys        map[string]crypto.PublicKey
	fetchedAt   time.Time
	lastAttempt time.Time
}

const (
	maxTokenBytes   = 16 << 10
	maxJWKSBytes    = 1 << 20
	minHMACSecret   = 32
	defaultCacheTTL = 5 * time.Minute
	defaultMinRefr  = 30 * time.Second
)

func NewVerifier(cfg Config) (*Verifier, error) {
	cfg.SoleAdminEmail = strings.ToLower(strings.TrimSpace(cfg.SoleAdminEmail))
	if !validEmail(cfg.SoleAdminEmail) {
		return nil, errors.New("auth: SOLE_ADMIN_EMAIL obrigatório e válido (único administrador do ambiente)")
	}
	hasJWKS := strings.TrimSpace(cfg.JWKSURL) != ""
	hasSecret := len(cfg.HMACSecret) > 0
	if hasJWKS == hasSecret {
		return nil, errors.New("auth: configure exatamente uma fonte de chave JWT (JWT_JWKS_URL ou JWT_HMAC_SECRET)")
	}
	if hasSecret && len(cfg.HMACSecret) < minHMACSecret {
		return nil, fmt.Errorf("auth: segredo HMAC deve ter ao menos %d bytes", minHMACSecret)
	}
	if hasJWKS {
		if err := validateJWKSURL(cfg.JWKSURL); err != nil {
			return nil, err
		}
	}
	if cfg.Leeway < 0 || cfg.Leeway > 5*time.Minute {
		return nil, errors.New("auth: leeway fora do intervalo permitido (0 a 5m)")
	}
	if cfg.JWKSCacheTTL <= 0 {
		cfg.JWKSCacheTTL = defaultCacheTTL
	}
	if cfg.JWKSMinRefresh < 0 {
		return nil, errors.New("auth: JWKSMinRefresh não pode ser negativo")
	}
	if cfg.JWKSMinRefresh == 0 {
		cfg.JWKSMinRefresh = defaultMinRefr
	}
	if cfg.HTTPClient == nil {
		cfg.HTTPClient = &http.Client{Timeout: 5 * time.Second}
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	return &Verifier{cfg: cfg}, nil
}

func validEmail(email string) bool {
	if email == "" || strings.ContainsAny(email, " \t\r\n") {
		return false
	}
	local, domain, ok := strings.Cut(email, "@")
	return ok && local != "" && strings.Contains(domain, ".") &&
		!strings.HasPrefix(domain, ".") && !strings.HasSuffix(domain, ".") &&
		!strings.Contains(domain, "@")
}

func validateJWKSURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return errors.New("auth: JWT_JWKS_URL inválida")
	}
	if u.Scheme == "https" {
		return nil
	}
	// HTTP puro só para desenvolvimento local; em produção a busca de chaves
	// precisa de TLS, senão um MITM poderia trocar as chaves públicas.
	if u.Scheme == "http" && isLoopbackHost(u.Hostname()) {
		return nil
	}
	return errors.New("auth: JWT_JWKS_URL deve usar https (http só em localhost)")
}

func isLoopbackHost(host string) bool {
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

type jwtHeader struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
	Kid string `json:"kid"`
}

// Verify valida assinatura e claims temporais/iss/aud e devolve as claims
// autorizadas. Qualquer falha retorna erro e nenhuma claim é aproveitada.
func (v *Verifier) Verify(ctx context.Context, token string) (Claims, error) {
	if v == nil {
		return Claims{}, errors.New("auth: verificador não configurado")
	}
	if len(token) == 0 || len(token) > maxTokenBytes {
		return Claims{}, errors.New("auth: token ausente ou grande demais")
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return Claims{}, errors.New("auth: token malformado")
	}
	headerRaw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return Claims{}, errors.New("auth: cabeçalho ilegível")
	}
	var header jwtHeader
	if err := json.Unmarshal(headerRaw, &header); err != nil {
		return Claims{}, errors.New("auth: cabeçalho inválido")
	}
	if header.Typ != "" && !strings.EqualFold(header.Typ, "JWT") && !strings.EqualFold(header.Typ, "at+jwt") {
		return Claims{}, errors.New("auth: typ não aceito")
	}
	payloadRaw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return Claims{}, errors.New("auth: payload ilegível")
	}
	signature, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(signature) == 0 {
		return Claims{}, errors.New("auth: assinatura ilegível")
	}
	signingInput := parts[0] + "." + parts[1]
	if err := v.verifySignature(ctx, header, signingInput, signature); err != nil {
		return Claims{}, err
	}

	dec := json.NewDecoder(bytes.NewReader(payloadRaw))
	dec.UseNumber()
	var payload map[string]any
	if err := dec.Decode(&payload); err != nil {
		return Claims{}, errors.New("auth: payload inválido")
	}
	return v.claimsFromPayload(payload)
}

func (v *Verifier) verifySignature(ctx context.Context, header jwtHeader, signingInput string, signature []byte) error {
	alg := header.Alg
	if len(v.cfg.HMACSecret) > 0 {
		hashFn, ok := hmacHash(alg)
		if !ok {
			return fmt.Errorf("auth: alg %q não aceito com segredo HMAC", alg)
		}
		mac := hmac.New(hashFn, v.cfg.HMACSecret)
		mac.Write([]byte(signingInput))
		if !hmac.Equal(mac.Sum(nil), signature) {
			return errors.New("auth: assinatura inválida")
		}
		return nil
	}

	// Fonte JWKS: somente algoritmos assimétricos.
	if _, isHMAC := hmacHash(alg); isHMAC || alg == "none" || alg == "" {
		return fmt.Errorf("auth: alg %q não aceito com JWKS", alg)
	}
	key, err := v.keyFor(ctx, header.Kid)
	if err != nil {
		return err
	}
	return verifyAsymmetric(alg, key, signingInput, signature)
}

func hmacHash(alg string) (func() hash.Hash, bool) {
	switch alg {
	case "HS256":
		return sha256.New, true
	case "HS384":
		return sha512.New384, true
	case "HS512":
		return sha512.New, true
	}
	return nil, false
}

func digestFor(alg string, input string) (crypto.Hash, []byte, error) {
	switch alg {
	case "RS256", "ES256", "PS256":
		sum := sha256.Sum256([]byte(input))
		return crypto.SHA256, sum[:], nil
	case "RS384", "ES384", "PS384":
		sum := sha512.Sum384([]byte(input))
		return crypto.SHA384, sum[:], nil
	case "RS512", "ES512", "PS512":
		sum := sha512.Sum512([]byte(input))
		return crypto.SHA512, sum[:], nil
	}
	return 0, nil, fmt.Errorf("auth: alg %q não suportado", alg)
}

func verifyAsymmetric(alg string, key crypto.PublicKey, signingInput string, signature []byte) error {
	if alg == "EdDSA" {
		pub, ok := key.(ed25519.PublicKey)
		if !ok {
			return errors.New("auth: chave não é Ed25519 para EdDSA")
		}
		if !ed25519.Verify(pub, []byte(signingInput), signature) {
			return errors.New("auth: assinatura inválida")
		}
		return nil
	}

	hashID, digest, err := digestFor(alg, signingInput)
	if err != nil {
		return err
	}

	switch {
	case strings.HasPrefix(alg, "RS"):
		pub, ok := key.(*rsa.PublicKey)
		if !ok {
			return errors.New("auth: chave não é RSA para " + alg)
		}
		if err := rsa.VerifyPKCS1v15(pub, hashID, digest, signature); err != nil {
			return errors.New("auth: assinatura inválida")
		}
		return nil
	case strings.HasPrefix(alg, "PS"):
		pub, ok := key.(*rsa.PublicKey)
		if !ok {
			return errors.New("auth: chave não é RSA para " + alg)
		}
		opts := &rsa.PSSOptions{SaltLength: rsa.PSSSaltLengthEqualsHash, Hash: hashID}
		if err := rsa.VerifyPSS(pub, hashID, digest, signature, opts); err != nil {
			return errors.New("auth: assinatura inválida")
		}
		return nil
	case strings.HasPrefix(alg, "ES"):
		pub, ok := key.(*ecdsa.PublicKey)
		if !ok {
			return errors.New("auth: chave não é EC para " + alg)
		}
		if err := checkECCurve(alg, pub); err != nil {
			return err
		}
		// Assinatura JWS é r||s em tamanho fixo, não ASN.1.
		keySize := (pub.Curve.Params().BitSize + 7) / 8
		if len(signature) != 2*keySize {
			return errors.New("auth: assinatura EC com tamanho inválido")
		}
		r := new(big.Int).SetBytes(signature[:keySize])
		s := new(big.Int).SetBytes(signature[keySize:])
		if !ecdsa.Verify(pub, digest, r, s) {
			return errors.New("auth: assinatura inválida")
		}
		return nil
	}
	return fmt.Errorf("auth: alg %q não suportado", alg)
}

func checkECCurve(alg string, pub *ecdsa.PublicKey) error {
	want := map[string]elliptic.Curve{
		"ES256": elliptic.P256(),
		"ES384": elliptic.P384(),
		"ES512": elliptic.P521(),
	}[alg]
	if want == nil || pub.Curve != want {
		return errors.New("auth: curva EC incompatível com " + alg)
	}
	return nil
}

// keyFor devolve a chave pública do kid, buscando o JWKS quando o cache está
// vencido ou o kid é desconhecido (rotação de chaves), com limite de
// frequência. Falha de rede ou kid ausente após a busca = recusa.
func (v *Verifier) keyFor(ctx context.Context, kid string) (crypto.PublicKey, error) {
	now := v.cfg.Now()

	v.mu.Lock()
	if key, ok := v.lookupLocked(kid); ok && now.Sub(v.fetchedAt) < v.cfg.JWKSCacheTTL {
		v.mu.Unlock()
		return key, nil
	}
	if !v.lastAttempt.IsZero() && now.Sub(v.lastAttempt) < v.cfg.JWKSMinRefresh {
		// Dentro da janela anti-spam: só usa cache ainda válido.
		key, ok := v.lookupLocked(kid)
		fresh := ok && now.Sub(v.fetchedAt) < v.cfg.JWKSCacheTTL
		v.mu.Unlock()
		if fresh {
			return key, nil
		}
		return nil, errors.New("auth: chave de assinatura indisponível")
	}
	v.lastAttempt = now
	v.mu.Unlock()

	keys, err := v.fetchJWKS(ctx)
	if err != nil {
		return nil, err
	}

	v.mu.Lock()
	v.keys = keys
	v.fetchedAt = v.cfg.Now()
	key, ok := v.lookupLocked(kid)
	v.mu.Unlock()
	if !ok {
		return nil, errors.New("auth: kid desconhecido")
	}
	return key, nil
}

func (v *Verifier) lookupLocked(kid string) (crypto.PublicKey, bool) {
	if kid != "" {
		key, ok := v.keys[kid]
		return key, ok
	}
	// Sem kid só é seguro quando há exatamente uma chave publicada.
	if len(v.keys) == 1 {
		for _, key := range v.keys {
			return key, true
		}
	}
	return nil, false
}

type jwk struct {
	Kty string `json:"kty"`
	Use string `json:"use"`
	Kid string `json:"kid"`
	Alg string `json:"alg"`
	Crv string `json:"crv"`
	N   string `json:"n"`
	E   string `json:"e"`
	X   string `json:"x"`
	Y   string `json:"y"`
}

func (v *Verifier) fetchJWKS(ctx context.Context) (map[string]crypto.PublicKey, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, v.cfg.JWKSURL, nil)
	if err != nil {
		return nil, errors.New("auth: JWKS inacessível")
	}
	req.Header.Set("Accept", "application/json")
	resp, err := v.cfg.HTTPClient.Do(req)
	if err != nil {
		return nil, errors.New("auth: JWKS inacessível")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("auth: JWKS respondeu %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxJWKSBytes+1))
	if err != nil || len(body) > maxJWKSBytes {
		return nil, errors.New("auth: JWKS ilegível")
	}
	var doc struct {
		Keys []jwk `json:"keys"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return nil, errors.New("auth: JWKS inválido")
	}
	keys := make(map[string]crypto.PublicKey, len(doc.Keys))
	for _, k := range doc.Keys {
		if k.Use != "" && k.Use != "sig" {
			continue
		}
		pub, err := parseJWK(k)
		if err != nil {
			// Uma chave malformada não derruba as demais, mas também nunca
			// é usada: token apontando para ela será recusado.
			continue
		}
		keys[k.Kid] = pub
	}
	if len(keys) == 0 {
		return nil, errors.New("auth: JWKS sem chaves de assinatura utilizáveis")
	}
	return keys, nil
}

func b64Int(s string) (*big.Int, error) {
	raw, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil || len(raw) == 0 {
		return nil, errors.New("auth: JWK com inteiro inválido")
	}
	return new(big.Int).SetBytes(raw), nil
}

func parseJWK(k jwk) (crypto.PublicKey, error) {
	switch k.Kty {
	case "RSA":
		n, err := b64Int(k.N)
		if err != nil {
			return nil, err
		}
		eBig, err := b64Int(k.E)
		if err != nil || !eBig.IsInt64() {
			return nil, errors.New("auth: JWK RSA com expoente inválido")
		}
		e := eBig.Int64()
		if n.BitLen() < 2048 || e < 3 || e%2 == 0 || e > 1<<31-1 {
			return nil, errors.New("auth: JWK RSA fraca ou inválida")
		}
		return &rsa.PublicKey{N: n, E: int(e)}, nil
	case "EC":
		var curve elliptic.Curve
		switch k.Crv {
		case "P-256":
			curve = elliptic.P256()
		case "P-384":
			curve = elliptic.P384()
		case "P-521":
			curve = elliptic.P521()
		default:
			return nil, errors.New("auth: JWK EC com curva não suportada")
		}
		x, err := b64Int(k.X)
		if err != nil {
			return nil, err
		}
		y, err := b64Int(k.Y)
		if err != nil {
			return nil, err
		}
		if !curve.IsOnCurve(x, y) {
			return nil, errors.New("auth: JWK EC fora da curva")
		}
		return &ecdsa.PublicKey{Curve: curve, X: x, Y: y}, nil
	case "OKP":
		if k.Crv != "Ed25519" {
			return nil, errors.New("auth: JWK OKP não suportada")
		}
		raw, err := base64.RawURLEncoding.DecodeString(k.X)
		if err != nil || len(raw) != ed25519.PublicKeySize {
			return nil, errors.New("auth: JWK Ed25519 inválida")
		}
		return ed25519.PublicKey(raw), nil
	}
	return nil, fmt.Errorf("auth: JWK kty %q não suportado", k.Kty)
}

func (v *Verifier) claimsFromPayload(p map[string]any) (Claims, error) {
	now := v.cfg.Now()
	leeway := v.cfg.Leeway

	sub, _ := p["sub"].(string)
	if strings.TrimSpace(sub) == "" {
		return Claims{}, errors.New("auth: sub ausente")
	}
	exp, ok := numericDate(p["exp"])
	if !ok {
		return Claims{}, errors.New("auth: exp ausente ou inválido")
	}
	if now.After(exp.Add(leeway)) {
		return Claims{}, errors.New("auth: token expirado")
	}
	if raw, present := p["nbf"]; present {
		nbf, ok := numericDate(raw)
		if !ok || now.Add(leeway).Before(nbf) {
			return Claims{}, errors.New("auth: token ainda não válido")
		}
	}
	if raw, present := p["iat"]; present {
		iat, ok := numericDate(raw)
		if !ok || iat.After(now.Add(leeway)) {
			return Claims{}, errors.New("auth: iat inválido")
		}
	}

	iss, _ := p["iss"].(string)
	if v.cfg.Issuer != "" && iss != v.cfg.Issuer {
		return Claims{}, errors.New("auth: iss não confere")
	}
	aud := stringList(p["aud"])
	if v.cfg.Audience != "" {
		found := false
		for _, a := range aud {
			if a == v.cfg.Audience {
				found = true
			}
		}
		if !found {
			return Claims{}, errors.New("auth: aud não confere")
		}
	}

	email, _ := p["email"].(string)
	email = strings.ToLower(strings.TrimSpace(email))
	claims := Claims{
		Subject:   sub,
		Email:     email,
		Issuer:    iss,
		Audience:  aud,
		ExpiresAt: exp,
	}
	collectAuthorization(p, &claims)
	if meta, ok := p["app_metadata"].(map[string]any); ok {
		collectAuthorization(meta, &claims)
	}
	// user_metadata é ignorado de propósito: é editável pelo usuário.

	// Administrador único por ambiente: papel/escopo administrativo de
	// qualquer outro e-mail é removido, mesmo se a claim vier assinada
	// (linha antiga, app_metadata desatualizado). O e-mail da allowlist
	// recebe todas as funções. E-mail explicitamente não verificado em
	// claim confiável (topo/app_metadata) não exerce admin; a confirmação
	// também é exigida no banco/RLS e deve ser exigida no provedor Auth.
	soleAdmin := email != "" && email == v.cfg.SoleAdminEmail &&
		!explicitlyUnverified(p)
	roles := make([]string, 0, len(claims.Roles)+2)
	for _, role := range claims.Roles {
		if (role == RoleSuperAdmin || role == RoleAdmin) && !soleAdmin {
			continue
		}
		roles = append(roles, role)
	}
	if soleAdmin {
		roles = append([]string{RoleSuperAdmin, RoleAdmin}, roles...)
	}
	claims.Roles = dedupe(roles)
	claims.TerminalIDs = dedupe(claims.TerminalIDs)
	scopes := make([]string, 0, len(claims.Scopes))
	for _, scope := range dedupe(claims.Scopes) {
		if (scope == ScopeDrawsLock || scope == ScopeDrawsExecute) && !soleAdmin {
			continue
		}
		scopes = append(scopes, scope)
	}
	for _, role := range claims.Roles {
		scopes = append(scopes, roleScopes[role]...)
	}
	claims.Scopes = dedupe(scopes)
	return claims, nil
}

func explicitlyUnverified(p map[string]any) bool {
	if v, ok := p["email_verified"].(bool); ok && !v {
		return true
	}
	if meta, ok := p["app_metadata"].(map[string]any); ok {
		if v, ok := meta["email_verified"].(bool); ok && !v {
			return true
		}
	}
	return false
}

// collectAuthorization extrai papéis/escopos/vínculo de terminal de um mapa
// de claims confiável (nível superior assinado ou app_metadata).
func collectAuthorization(m map[string]any, claims *Claims) {
	for _, role := range stringList(m["roles"]) {
		if r := strings.ToUpper(strings.TrimSpace(role)); knownRoles[r] {
			claims.Roles = append(claims.Roles, r)
		}
	}
	// "role" singular: só vale se for papel da aplicação. Valores do
	// provedor como "authenticated"/"anon"/"service_role" não concedem nada.
	for _, key := range []string{"app_role", "role"} {
		if r, ok := m[key].(string); ok {
			if r = strings.ToUpper(strings.TrimSpace(r)); knownRoles[r] {
				claims.Roles = append(claims.Roles, r)
			}
		}
	}
	for _, key := range []string{"scope", "scp"} {
		for _, scope := range stringList(m[key]) {
			for _, s := range strings.Fields(scope) {
				claims.Scopes = append(claims.Scopes, strings.ToLower(s))
			}
		}
	}
	if id, ok := m["terminal_id"].(string); ok && strings.TrimSpace(id) != "" {
		claims.TerminalIDs = append(claims.TerminalIDs, strings.TrimSpace(id))
	}
	for _, id := range stringList(m["terminal_ids"]) {
		if id = strings.TrimSpace(id); id != "" {
			claims.TerminalIDs = append(claims.TerminalIDs, id)
		}
	}
}

func numericDate(v any) (time.Time, bool) {
	n, ok := v.(json.Number)
	if !ok {
		return time.Time{}, false
	}
	secs, err := n.Float64()
	if err != nil {
		return time.Time{}, false
	}
	return time.Unix(int64(secs), 0).UTC(), true
}

// stringList aceita string única ou lista de strings; qualquer outro tipo é
// ignorado (não concede nada).
func stringList(v any) []string {
	switch t := v.(type) {
	case string:
		if strings.TrimSpace(t) == "" {
			return nil
		}
		return []string{t}
	case []any:
		out := make([]string, 0, len(t))
		for _, item := range t {
			if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
				out = append(out, s)
			}
		}
		return out
	}
	return nil
}

func dedupe(in []string) []string {
	seen := make(map[string]bool, len(in))
	out := make([]string, 0, len(in))
	for _, s := range in {
		if s == "" || seen[s] {
			continue
		}
		seen[s] = true
		out = append(out, s)
	}
	return out
}
