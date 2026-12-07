import type { AreaSlug } from "../types";

export interface SeedQuestion {
  content: string; // the post text, Brazilian Portuguese
  subskill: string; // MUST be one of the subskill ids of that area in areas.ts
  difficulty: 1 | 2 | 3 | 4 | 5;
}

export const SEED_QUESTIONS: Record<AreaSlug, SeedQuestion[]> = {
  "corporate-finance": [
    {
      subskill: "time-value",
      difficulty: 1,
      content:
        "Você pode receber R$ 1.000 hoje ou R$ 1.080 daqui a um ano. Com uma taxa de desconto de 10% ao ano, qual opção vale mais hoje — e a sua escolha muda se a taxa cair para 5% ao ano? Por quê?",
    },
    {
      subskill: "financial-statements",
      difficulty: 2,
      content:
        "Uma empresa aumenta as vendas em 30% e o lucro líquido também cresce 30% no mesmo período, mas o caixa operacional cai. Quais linhas da DRE e do balanço você olharia primeiro para explicar essa diferença, e que hipótese você testaria?",
    },
    {
      subskill: "capital-structure",
      difficulty: 3,
      content:
        "Sem impostos, Modigliani e Miller dizem que o valor da empresa não depende da proporção entre dívida e capital próprio. Com o benefício fiscal dos juros, o que deveria acontecer com o WACC conforme a alavancagem sobe, e quais custos de falência limitam esse efeito?",
    },
    {
      subskill: "valuation-dcf",
      difficulty: 4,
      content:
        "Um DCF com perpetuidade de Gordon usa g = 4% e WACC = 9%, com fluxo de R$ 100 milhões no último ano. Se o WACC cair para 7%, em quanto o valor terminal sobe, proporcionalmente? Por que a sensibilidade fica tão alta quando WACC e g ficam próximos?",
    },
    {
      subskill: "cost-of-capital",
      difficulty: 5,
      content:
        "Uma empresa brasileira se financia com 60% de capital próprio (custo de 16%) e 40% de dívida (custo de 12% antes de impostos, alíquota de 34%). Qual é o WACC, e por que usar o custo da dívida depois do imposto muda a decisão sobre um projeto com TIR de 13%?",
    },
  ],
  "quant-trading": [
    {
      subskill: "probability-stats",
      difficulty: 1,
      content:
        "Uma estratégia acerta 60% das operações, ganhando 1 unidade quando acerta e perdendo 1 quando erra, com operações independentes. Qual a chance de fechar as duas primeiras operações com lucro positivo, e por que uma expectativa positiva por operação não garante lucro no curto prazo?",
    },
    {
      subskill: "time-series",
      difficulty: 2,
      content:
        "Uma série de retornos diários com 250 observações tem autocorrelação de lag 1 igual a -0,03. Esse valor é estatisticamente relevante, considerando um intervalo aproximado de ±2/√n? Por que ele ainda pode ser irrelevante economicamente depois dos custos de transação?",
    },
    {
      subskill: "backtesting",
      difficulty: 3,
      content:
        "Você testou 500 combinações de parâmetros e escolheu a de maior Sharpe in-sample, que deu 2,8. Por que esse número provavelmente supera o desempenho real, e como um teste out-of-sample, com dados que não entraram na escolha, ajudaria a separar sinal de overfitting?",
    },
    {
      subskill: "alpha-signals",
      difficulty: 4,
      content:
        "Um sinal tem IC médio de 0,03, isto é, correlação de ranking com o retorno do mês seguinte, sobre um universo de 500 ações. Pela Lei Fundamental da Gestão Ativa, IR ≈ IC·√N, o que esse sinal sugere? E o que um turnover alto faria com esse IR?",
    },
    {
      subskill: "portfolio-construction",
      difficulty: 5,
      content:
        "Dois ativos têm volatilidade anual de 20% cada e correlação de 0,5. Um portfólio 50/50 tem volatilidade menor que 20%? Calcule a volatilidade aproximada. Por que a diversificação depende da correlação, e não apenas do número de ativos?",
    },
  ],
  trading: [
    {
      subskill: "equities",
      difficulty: 1,
      content:
        "Uma ação tem preço de R$ 50 e paga dividendo de R$ 2 no dia seguinte a uma data de corte. Se o preço cai para R$ 48 nesse dia, o que isso sugere sobre o ex-dividendo, e por que a queda não representa necessariamente uma perda para quem comprou antes?",
    },
    {
      subskill: "rates",
      difficulty: 2,
      content:
        "Um título com duration modificada de 7 vê sua yield subir 50 bps. Qual a variação aproximada do preço, em percentual, e por que ela é negativa? Para uma queda de 50 bps, a alta do preço seria do mesmo tamanho?",
    },
    {
      subskill: "fx",
      difficulty: 3,
      content:
        "Com juros de 13% ao ano no Brasil e 5% nos Estados Unidos, o dólar à vista está em R$ 5,00. Pela paridade coberta de juros, o que deveria acontecer com o preço a termo de 12 meses? Por que, na prática, o cupom cambial e o diferencial de juros podem divergir?",
    },
    {
      subskill: "derivatives-options",
      difficulty: 4,
      content:
        "Você vende uma opção de compra descoberta e o ativo sobe rapidamente, com a volatilidade implícita também subindo. Qual grega explica a perda imediata da posição, e por que o efeito de vega pode pesar mais do que o delta esperado nesse cenário?",
    },
    {
      subskill: "risk-pnl",
      difficulty: 5,
      content:
        "Uma mesa tem VaR diário de R$ 2 milhões a 99%, mas no último mês teve dois dias com perdas acima desse valor. O que isso indica sobre a calibragem do modelo, e como você usaria backtesting de exceções e cenários de estresse para decidir se o limite de risco precisa mudar?",
    },
  ],
  "system-design": [
    {
      subskill: "scalability-basics",
      difficulty: 1,
      content:
        "Um serviço atende 200 requisições por segundo em uma instância. Ao adicionar mais 3 instâncias idênticas atrás de um load balancer, a capacidade total chega a 800 req/s? Se o gargalo estiver em um banco de dados compartilhado, onde o sistema realmente deixa de escalar, e por quê?",
    },
    {
      subskill: "caching",
      difficulty: 2,
      content:
        "Um cache tem hit rate de 95%, com resposta em 2 ms, e um miss leva 50 ms no total. Qual a latência média esperada por leitura? Se o hit rate cair para 80%, o que acontece com essa média, e por que a relação não é linear?",
    },
    {
      subskill: "databases-storage",
      difficulty: 3,
      content:
        "Uma tabela com 500 milhões de linhas tem índice B-tree em user_id, e a consulta filtra por user_id e ordena por created_at. Por que um índice composto (user_id, created_at) costuma ser mais eficiente que dois índices separados, e o que muda no custo de escrita?",
    },
    {
      subskill: "messaging-streams",
      difficulty: 4,
      content:
        "Um consumidor de fila leva até 10 minutos para processar cada mensagem, mas o timeout de visibilidade é de 5 minutos. Quantas vezes a mesma mensagem pode ser entregue nesse cenário? Que propriedade de idempotência o consumidor precisa ter para não cobrar duas vezes o mesmo pedido?",
    },
    {
      subskill: "distributed-consistency",
      difficulty: 5,
      content:
        "Em um cluster de 5 réplicas com escritas em quórum W e leituras em quórum R, por que W = 3 e R = 3 garantem que a leitura enxergue a escrita mais recente mesmo com uma réplica fora do ar? O que muda se W = 2 e R = 2?",
    },
  ],
  "software-engineering": [
    {
      subskill: "version-control-ci",
      difficulty: 1,
      content:
        "Um pipeline de CI roda os testes somente na branch main, depois que o merge já foi feito. Qual o risco de integrar código quebrado dessa forma, e que mudança no fluxo de branches e nos checks obrigatórios evitaria o problema sem atrasar o time?",
    },
    {
      subskill: "testing",
      difficulty: 2,
      content:
        "Um teste unitário de uma função de desconto continua passando mesmo quando você troca o operador > por >= na condição. O que esse sintoma revela sobre a cobertura do teste, e quais casos de borda você escreveria para pegar essa regressão?",
    },
    {
      subskill: "data-structures-algorithms",
      difficulty: 3,
      content:
        "Você precisa contar quantos pares de um array com 10^6 inteiros somam exatamente 1000. Com o array ordenado, dois ponteiros resolvem em O(n), mas e se ele não estiver ordenado? Qual estrutura você usaria, e qual o custo médio e o custo no pior caso?",
    },
    {
      subskill: "concurrency",
      difficulty: 4,
      content:
        "Duas threads incrementam um contador compartilhado 1.000.000 de vezes cada, sem sincronização, e o resultado final é 1.730.000 em vez de 2.000.000. Por que counter++ não é atômico, e o que mudaria se você usasse um lock ou uma operação atômica?",
    },
    {
      subskill: "performance",
      difficulty: 5,
      content:
        "Uma API passa de 80 ms para 400 ms de p99 após um deploy, enquanto a CPU fica em 30%. Antes de mexer no código, quais medições você faria para distinguir espera por I/O, contenção de lock e consultas N+1? Por que a média esconderia esse problema?",
    },
  ],
  "machine-learning": [
    {
      subskill: "supervised-learning",
      difficulty: 1,
      content:
        "Uma regressão linear para preço de imóveis aprende um coeficiente para a área. Se você trocar a unidade de metros quadrados para pés quadrados, o que acontece com esse coeficiente? A previsão para a mesma casa muda, e por quê?",
    },
    {
      subskill: "model-evaluation",
      difficulty: 2,
      content:
        "Um classificador de fraudes tem 99% de acurácia, mas apenas 1% das transações são fraudes. Por que essa métrica é enganosa neste caso, e qual combinação de precisão e recall você olharia antes de decidir que o modelo serve?",
    },
    {
      subskill: "bias-variance",
      difficulty: 3,
      content:
        "Um modelo polinomial de grau 15 tem erro de treino quase zero, mas erro de validação bem maior que o de um modelo de grau 3. Em que lado do trade-off viés-variância ele está, e que duas mudanças, como regularização L2 ou mais dados, você esperaria que reduzissem essa diferença?",
    },
    {
      subskill: "feature-engineering",
      difficulty: 4,
      content:
        "Você cria uma feature com a média do alvo por cidade, calculada sobre o dataset inteiro antes de separar treino e teste. Por que isso causa vazamento de dados, e como o cálculo deveria ser feito para que a validação continue honesta?",
    },
    {
      subskill: "neural-networks",
      difficulty: 5,
      content:
        "Uma rede com duas camadas ocultas e ativação sigmoide sofre com gradientes muito pequenos no início do treino. Por que a derivada da sigmoide vale no máximo 0,25, o que acontece com o produto dessas derivadas entre camadas, e que mudança de ativação ou de inicialização atenuaria o problema?",
    },
  ],
  ai: [
    {
      subskill: "prompting-context",
      difficulty: 1,
      content:
        "Um assistente recebe um prompt com 2 mil tokens de instruções no início, depois 150 mil tokens de documentos e a pergunta no final. Ele responde ignorando parte das instruções. Que fenômeno você suspeita, e como reorganizaria o contexto para melhorar a adesão?",
    },
    {
      subskill: "rag-retrieval",
      difficulty: 2,
      content:
        "Um sistema de RAG retorna sempre os 5 trechos semanticamente mais parecidos, mas a resposta certa está em um trecho que usa uma sigla diferente da pergunta. Por que a busca vetorial pura falha nesse caso, e o que uma busca híbrida com BM25 resolveria?",
    },
    {
      subskill: "evals",
      difficulty: 3,
      content:
        "Você avalia um chatbot com 50 perguntas e um LLM juiz dá nota média de 4,2 de 5. Se você trocar o modelo juiz e a nota cair para 3,6, o que isso revela sobre a validade da métrica? Como você calibraria o juiz contra avaliações humanas?",
    },
    {
      subskill: "transformers",
      difficulty: 4,
      content:
        "Em uma cabeça de atenção com d_k = 64, o produto escalar entre queries e keys cresce em variância conforme a dimensão aumenta. Por que dividir por √d_k estabiliza o softmax, e o que aconteceria com os pesos de atenção sem essa divisão?",
    },
    {
      subskill: "agents-tools",
      difficulty: 5,
      content:
        "Um agente com 10 ferramentas recebe uma tarefa e chama a mesma ferramenta de busca 40 vezes em loop, sem progresso. Quais limites, critérios de parada e registro de estado você colocaria? Por que a descrição de cada ferramenta pesa tanto na escolha que o agente faz?",
    },
  ],
  mathematics: [
    {
      subskill: "calculus",
      difficulty: 1,
      content:
        "A função f(x) = x² − 4x tem derivada zero em x = 2. Como você justificaria, a partir do sinal da segunda derivada, que esse ponto é um mínimo, e não um máximo ou um ponto de inflexão?",
    },
    {
      subskill: "linear-algebra",
      difficulty: 2,
      content:
        "Uma matriz 3×3 tem colunas linearmente dependentes. Qual é o seu determinante, qual a dimensão do espaço nulo, e por que isso impede que o sistema Ax = b tenha solução única?",
    },
    {
      subskill: "probability",
      difficulty: 3,
      content:
        "Uma urna tem 3 bolas vermelhas e 2 azuis. Você retira duas bolas sem reposição e sabe que a primeira é vermelha. Qual a probabilidade de a segunda também ser vermelha? Por que a intuição de que continua valendo 3/5 está errada?",
    },
    {
      subskill: "optimization",
      difficulty: 4,
      content:
        "Minimize f(x, y) = x² + y² sujeito a x + y = 1. No ponto ótimo, os gradientes são paralelos. Qual é esse ponto, qual o multiplicador de Lagrange correspondente, e como você verificaria que a solução é de fato um mínimo global?",
    },
    {
      subskill: "proofs",
      difficulty: 5,
      content:
        "Por que vale a afirmação “se n² é par, então n é par”, para todo inteiro n? Qual estratégia de prova, por contrapositiva ou por contradição, você escolheria para justificá-la sem recorrer a exemplos numéricos?",
    },
  ],
};
