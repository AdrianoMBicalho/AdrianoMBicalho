# Checklist — testar navegador + vscode-live

Plugins do marketplace `painel` (oscarandreazza/claude-painel).
Terminal **Ghostty ou kitty, fora do tmux**. Sessão cloud não desenha o painel.

---

## Fase 0 — Pré-requisitos (uma vez)

```bash
brew install terminal-browser || brew upgrade terminal-browser
brew install --cask visual-studio-code
terminal-browser --version        # precisa ser 0.15+
code --version                    # precisa responder
claude plugin disable terminal-browser@terminal-browser 2>/dev/null
```

- [ ] `terminal-browser` 0.15 ou mais nova
- [ ] `code` responde
- [ ] plugin original `terminal-browser` desligado (senão briga pelo `/browser`)

## Fase 1 — Reiniciar

- [ ] Fechar e reabrir o Claude Code
      (sem isso, nem as tools `mcp__navegador__*` nem o `/vscode` registram)

---

## Fase 2 — Navegador (base, testa primeiro)

Prompt:

```
testa o navegador: abre example.com no painel, confirma o título, vai pra
duckduckgo.com, pesquisa "terminal browser", espera os resultados e fecha com o card.
```

- [ ] painel desenhou ao lado da conversa
- [ ] example.com abriu, título confirmado
- [ ] trocou pra duckduckgo na mesma aba (sem 2a aba)
- [ ] busca rodou, verificação entrou no placar
- [ ] card fechou com relatório

> Se o painel não aparecer, para aqui — o vscode-live roda em cima dele.
> Conferir: versão do terminal-browser, plugin original desligado, terminal certo.

---

## Fase 3 — VS Code live (roda em cima do navegador)

Prompt:

```
/vscode
```

- [ ] VS Code web pintou no painel, na pasta da sessão

Depois:

```
edita o README.md: adiciona uma linha no topo escrito "teste claude live",
salva, e me diz o que apareceu no painel
```

- [ ] árvore expandiu até o arquivo e selecionou
- [ ] aba animou (badge girando / cor pulsando) -> `C` verde no fim
- [ ] linhas mudadas acenderam em verde com "<- Claude"
- [ ] diff antes x depois abriu com título tipo `README.md . ... (+1 -0)`
- [ ] aba **Claude** na lateral mostrou o arquivo em "Editando"

---

## Fase 4 — Encerrar

```
/vscode stop
```

- [ ] servidor do VS Code desligado

---

## Versão express (só confirmar que os painéis abrem)

```
abre example.com no painel e fecha
```
```
/vscode
```
```
/vscode stop
```

---

## Notas de segurança (lidas no código dos plugins)

- `navegador`: fork do `terminal-browser` (zenbu-labs, MIT). Painel client-side.
- `vscode-live`: sobe VS Code web via CLI oficial da Microsoft (`code serve-web`)
  em `127.0.0.1`, só local.
- "Perguntar ao Claude..." do editor escreve no prompt mas **nunca envia sozinho** —
  o Enter é sempre seu.
- Buscas por comando mandam pro painel só caminho e linha, **nunca o conteúdo** do arquivo.
