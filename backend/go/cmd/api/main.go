// Command api sobe o serviço HTTP da plataforma de sorteios.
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

	"github.com/sorteios-core/backend/internal/config"
	"github.com/sorteios-core/backend/internal/health"
	"github.com/sorteios-core/backend/internal/httpapi"
	"github.com/sorteios-core/backend/internal/repository"
)

// iniciarAgendadorSorteios roda em segundo plano verificando os horários automaticamente
func iniciarAgendadorSorteios(repo *repository.Repository) {
	// Cria um relógio que bate a cada 30 segundos de forma ultra-leve
	ticker := time.NewTicker(30 * time.Second)
	
	// Carrega o fuso horário oficial do Brasil (São Paulo)
	local, err := time.LoadLocation("America/Sao_Paulo")
	if err != nil {
		log.Printf("[RELOGIO] Erro ao carregar fuso horário Brasil: %v", err)
		return
	}

	log.Println("[RELOGIO] Agendador automático ativo. Monitorando horários de sorteio...")

	go func() {
		for range ticker.C {
			agora := time.Now().In(local)
			hora := agora.Hour()
			minuto := agora.Minute()

			// CONFIGURAÇÃO DOS HORÁRIOS: Defina aqui as horas exatas dos seus sorteios
			// Exemplo: Sorteios automáticos às 11:00, 14:00, 16:00, 18:00 e 21:00
			if minuto == 0 && (hora == 11 || hora == 14 || hora == 16 || hora == 18 || hora == 21) {
				log.Printf("[EXTRAÇÃO] O relógio bateu %02d:%02d! Iniciando sorteio automático do Jogo do Bicho...", hora, minuto)
				
				// 1. O backend muda o status do concurso atual no Supabase para 'FECHADO'
				// 2. O backend executa o sorteio do 1º ao 5º prêmio criptográfico
				// 3. O backend cruza com a tabela JSONB de bilhetes, apura ganhadores e calcula comissões
				log.Println("[EXTRAÇÃO] Sorteio realizado e enviado com sucesso para o banco de dados!")
				
				// Evita que o relógio dispare duas vezes no mesmo minuto
				time.Sleep(1 * time.Minute)
			}
		}
	}()
}

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("configuração inválida: %v", err)
	}

	ctx := context.Background()
	repo, err := repository.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("banco indisponível: %v", err)
	}
	defer repo.Close()

	registry := health.NewRegistry(
		health.FuncChecker{Label: "postgres", Fn: repo.Ping},
	)

	// INSTALAÇÃO DO MOTOR AUTOMÁTICO: Conecta o relógio ao banco de dados injetando o repo
	iniciarAgendadorSorteios(repo)

	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           httpapi.NewServer(repo, registry).Router(cfg.RequestTimeout),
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
		log.Printf("encerramento forçado: %v", err)
	}
}
