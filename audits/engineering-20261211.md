# Auditoria de engenharia — 11/12/2026

Baseline: `da9a131afc750d2935f77b65f01f1147e83a2168`. Escopo: transporte ordenado compartilhado e gate de coleta; não altera pontuações, instrumentos, destinos, conteúdo ou backend.

| Achado | AS IS | TO BE | Critério |
|---|---|---|---|
| P0 — precedência clínica | captura de submit podia preceder gate da UI | transporte consulta canSubmit e falha fechado | teste de coleta não liberada |
| P1 — duplicidade | cada tentativa gera novo ID, inclusive timeout | bloqueio concorrente e reutilização do ID para snapshot idêntico dentro de cinco minutos | teste de retry, recibo e reenvio |
| P1 — resposta não marcada | fallback podia ler valor de radio não selecionado | exclui radio e checkbox do fallback | teste campo sem resposta |
| P1 — testes obsoletos | contrato esperava flag V3, código atual usa V5 | teste reconhece guardas reais | gate de contrato |

A deduplicação do backend depende do CacheService (não é garantia transacional durável); não persistimos respostas no armazenamento local. Sem confirmação, conteúdo alterado não é reenviado automaticamente. A operação externa deve ser confirmada com o profissional. O teste utiliza dados sintéticos, sem POST real. As configurações atuais liberam somente humor, ansiedade e autoestima para coleta; os outros 12 não foram reativados. O GitHub Pages permanece estático. Não há novas dependências de produção.

## Segunda onda

- Gate de regressão anterior falhou porque ainda esperava classificações clínicas deliberadamente removidas. Testes reconciliados com a política existente (HAM-A adaptada sem faixa automática; índice de suicídio sem declaração de ausência de risco). Código de scoring não alterado.
- Interface de observações agora informa que abrir WhatsApp não é confirmar envio; preserva o texto e evita navegação dupla por `window.open` com `noopener`.
- Parâmetro de instrumento desconhecido não acessa propriedades herdadas do objeto de schemas.
- Novo pipeline de smoke/E2E local e Lighthouse comparativo, sem dependências de produção. Verificar resultados no GitHub Actions antes de promover.
