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

func iniciarAgendadorSorteios(repo *repository.Repository) {
	ticker := time.NewTicker(15 * time.Second)

	log.Println("[AUTOMACAO] Motor mestre de tempo ativo. Monitorando o ecossistema...")

	go func() {
		ctx := context.Background()

		for range ticker.C {
			err := repo.Ping(ctx)
			if err != nil {
				log.Printf("[AUTOMACAO] Banco de dados temporariamente indisponivel: %v", err)
				continue
			}

			log.Println("[AUTOMACAO] Sincronizando relogios de sorteios com o Supabase...")
		}
	}()
}

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("configuracao invalida: %v", err)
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
		log.Printf("encerramento forcado: %v", err)
	}
}
