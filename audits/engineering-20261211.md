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

## Terceira onda — defeito confirmado no E2E

- A coleta ordenada de humor/ansiedade/autoestima prevê somente nome e vetor clínico. A UI ainda renderizava metadados legados (e-mail, telefone e datas) e os campos obrigatórios bloqueavam a submissão. A causa foi confirmada no teste real de navegador; a interface passa a renderizar apenas nome e itens clínicos para essas três rotas, sem mudar os schemas, payload, código de pontuação ou fluxo de cadastro.
- Hash BDI-II: o bloco clínico da candidata é idêntico ao de main antes da intervenção. A comparação dos commits `3ccf5ef4` → `0c560a58` → `2c913f90` → `da9a131a` encontrou exatamente duas mudanças históricas: título e correção de pronome numa opção de segurança. O fixture anterior não foi atualizado nesses commits. Reconciliado com o hash atual comprovado pelo CI; nenhuma questão alterada nesta auditoria. A validação psicométrica independente permanece fora do escopo da reconciliação.
- Rotas inválidas não inicializam a camada clínica e o nome legado oculto não deixa um rótulo duplicado. Os resultados do Lighthouse anterior (uma rodada local) foram 86/100 para performance na baseline e 84/100 na candidata; acessibilidade 100/100, boas práticas 96/100, SEO 63/100 em ambas. Não há ganho de velocidade demonstrado nessa medição; CLS caiu de 0,00635 para 0,00227, ambos baixos.

## Quarta onda — estado de conclusão

E2E da terceira candidata confirmou coleta e recibo, mas detectou que `.questionnaire{display:grid}` anulava o atributo `hidden` após a confirmação. Corrigidos o estado semântico, o foco/interação e a regra de CSS; a mensagem não presume entrega secundária por e-mail. A produção somente será promovida após regressão.
