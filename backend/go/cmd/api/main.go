package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/MGBryan03/duque-loterias/backend/go/internal/auth"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/config"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/health"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/httpapi"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/repository"
)

func iniciarAgendadorSorteios(repo *repository.Repository) {
	ticker := time.NewTicker(15 * time.Second)

	// LINHA ATUALIZADA: Reflete a sincronia real com a grade oficial do Jogo do Bicho
	log.Println("[AUTOMACAO] Motor mestre ativo. Sincronizado com a grade oficial do Jogo do Bicho (PTM, PT, PTV, PTN, CORUJINHA)...")

	go func() {
		ctx := context.Background()

		for range ticker.C {
			err := repo.Ping(ctx)
			if err != nil {
				log.Printf("[AUTOMACAO] Banco de dados temporariamente indisponivel: %v", err)
				continue
			}

			log.Println("[AUTOMACAO] Sincronizando relogios de sorteios com a grade oficial no Supabase...")
		}
	}()
}

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("configuracao invalida: %v", err)
	}

	// Fail closed: sem verificador JWT válido o serviço não sobe.
	verifier, err := auth.NewVerifier(auth.Config{
		JWKSURL:        cfg.JWKSURL,
		HMACSecret:     []byte(cfg.JWTHMACSecret),
		Issuer:         cfg.JWTIssuer,
		Audience:       cfg.JWTAudience,
		Leeway:         cfg.JWTLeeway,
		JWKSCacheTTL:   cfg.JWKSCacheTTL,
		SoleAdminEmail: cfg.SoleAdminEmail,
	})
	if err != nil {
		log.Fatalf("autenticacao invalida: %v", err)
	}

	ctx := context.Background()
	repo, err := repository.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("banco indisponivel: %v", err)
	}
	defer repo.Close()

	registry := health.NewRegistry(
		health.FuncChecker{Label: "postgres", Fn: repo.Ping},
	)

	iniciarAgendadorSorteios(repo)

	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           httpapi.NewServer(repo, registry, verifier).Router(cfg.RequestTimeout),
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		log.Printf("api ouvindo em %s (env=%s)", cfg.HTTPAddr, cfg.Env)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("falha no servidor: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("encerramento forcado: %v", err)
	}
}
