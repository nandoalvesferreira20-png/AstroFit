
# AstroFit

AstroFit é um diário pessoal de alimentação, hidratação e peso. A aplicação roda no navegador e salva os dados no dispositivo. O cardápio semanal pode ser consultado separadamente do consumo registrado.

## Executar

Na pasta `AstroFit`, com Node.js 24 e npm:

```powershell
npm.cmd ci
npm.cmd run dev -- --host 0.0.0.0
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Para acessar pelo celular durante o desenvolvimento, abra o endereço de rede mostrado pelo Vite em um dispositivo na mesma rede. Para uso habitual, publique o conteúdo de `dist` em um endereço HTTPS. O manifest declara a abertura em janela independente e os ícones para instalação nos navegadores compatíveis. A aplicação precisa carregar os arquivos do site para abrir. O lembrete de hidratação é exibido com a aba aberta e visível.

O navegador separa os dados por endereço, porta e dispositivo. Para transferir dados, exporte o backup JSON em Configurações e restaure-o no navegador de destino. A exportação CSV contém o histórico alimentar, de água e de peso para consulta.

## Migração e persistência

O projeto original usa React e Vite. A chave `fitness-app` do armazenamento local reunia alimentos, lançamentos alimentares vinculados ao cadastro atual, registros de água e estruturas de treino e medidas corporais. Evolução e Treinos eram telas básicas. A navegação usava apenas a barra inferior e não havia cardápio versionado, porções precisas ou histórico nutricional imutável.

A migração para `nutritionVersion: 1` mantém a mesma chave, as coleções originais e as metas de calorias e água já salvas. Novos perfis usam 2.000 kcal e 3.000 ml. Cada lançamento anterior recebe um snapshot calculado com o cadastro disponível na migração. O diário sinaliza relações antigas cujo alimento não está disponível. Alterações são persistidas como uma única gravação no armazenamento local. O sistema usa datas e horários em America/Sao_Paulo.

Dados, componentes e validação estão em `src/services/nutrition.js`, `src/services/planImport.js`, `src/services/storage.js` e `src/nutrition/`. `src/App.jsx` integra os fluxos e a navegação. `public/manifest.webmanifest` e os ícones configuram o suporte à instalação.

## Planejamento original

A primeira abertura carrega `src/nutrition/original-plan.json`, transcrito das tabelas de `Cardapio do mo.docx`. Foram cadastrados 36 alimentos, 60 porções com referências próprias, 73 itens distribuídos nas 12 refeições detalhadas de segunda a quarta e 46 parágrafos de orientações em 8 categorias. Quinta a domingo têm somente os totais semanais declarados e aparecem como aguardando cadastro de refeições.

O importador preserva os totais informados, as somas dos ingredientes e as diferenças. As 12 refeições e os três dias detalhados divergem em pelo menos um valor. Valores de energia declarados e somados, respectivamente, em kcal:

| Dia | Café da manhã | Almoço | Café da tarde | Jantar | Dia |
| --- | --- | --- | --- | --- | --- |
| Segunda | 454 / 455 | 625 / 624 | 334 / 335 | 588 / 587 | 2.001 / 2.001 |
| Terça | 467 / 467 | 646 / 647 | 331 / 332 | 571 / 570 | 2.015 / 2.016 |
| Quarta | 488 / 488 | 618 / 617 | 325 / 326 | 575 / 575 | 2.005 / 2.006 |

O editor lista nove diferenças proporcionais acima da precisão declarada no documento e seis pares de medidas caseiras para revisão, incluindo duas descrições distintas para 8 g de azeite. Os pesos e volumes foram preservados. A conferência complementar comparou diretamente as tabelas do DOCX com o JSON interno e os quatro arquivos auxiliares.

### Reconciliação dos arquivos auxiliares

| Dado | Arquivos auxiliares | AstroFit após a conferência |
| --- | ---: | ---: |
| Alimentos e preparações | 35 | 36 |
| Porções | 59 | 60 |
| Ingredientes nas refeições | 73 | 73 |
| Refeições detalhadas | 12 | 12 |
| Totais diários declarados | 7 no JSON | 7 |
| Orientações | 46 no DOCX | 46 |

Os 73 ingredientes no JSON e no CSV de refeições conferem com o DOCX em quantidade, unidade, medida caseira, calorias e macronutrientes. Os totais declarados das 12 refeições e dos sete dias também conferem com o JSON auxiliar. As metas enviadas coincidem com as referências do aplicativo, incluindo a faixa de 3.000 a 3.500 ml de água.

- O identificador auxiliar `A006` reúne o azeite de untar e o azeite de finalização. A porção de 3 g aparece nos dois contextos do DOCX e uma vez no catálogo auxiliar. O AstroFit preserva os dois cadastros e suas referências. O leite da panqueca já usa o cadastro de leite desnatado, com o nome original no ingrediente.
- Os auxiliares calculam por 100 g pela maior porção. O AstroFit mantém a referência cadastrada para arroz integral (130 g; auxiliar 150 g), feijão (100 g; auxiliar 130 g), maçã (160 g; auxiliar 200 g), aveia (20 g; auxiliar 40 g), cenoura (40 g; auxiliar 50 g) e laranja (80 g; auxiliar 170 g). Os valores por 100 g foram conferidos em relação à base escolhida por cada arquivo. Porções exatas continuam usando os valores do DOCX.
- `2 fatias médias` e `2 fatias medias` são grafias do DOCX para a mesma porção de tomate. Ambas permanecem para rastreabilidade. A conferência mantém as 15 divergências de fechamento, as 9 diferenças proporcionais e os 6 pares de medidas caseiras para revisão, incluindo as duas medidas de 8 g de azeite. Os auxiliares não acrescentaram divergências nutricionais aos ingredientes.
- A atualização não exige migração. Os testes verificam importação idempotente e a preservação de backups, consumo, hidratação, peso, favoritos e preferências.

## Novos cardápios

Em Configurações, crie uma versão ou duplique a que você deseja editar. Cadastre as refeições nos dias correspondentes e ative a versão quando estiver pronta. As versões ativadas ficam disponíveis para consulta e podem servir de base para novas versões.

Na importação, cada versão precisa de um identificador próprio. Reapresentar a mesma versão mantém a importação idempotente. A prévia mostra os alimentos, as refeições e as diferenças detectadas antes da confirmação.

- O formato auxiliar em português também é aceito. Selecione `cardapio_app.json` ou `refeicoes_cardapio.csv` como arquivo principal e, se disponíveis, `alimentos_cardapio.csv` e `porcoes_cardapio.csv` nos campos complementares. A prévia mostra as diferenças antes da confirmação. Reimportar as refeições originais reaproveita a versão inicial. Para incluir refeições detalhadas de quinta a domingo, informe um ID e nome inéditos. O importador cria uma versão com as refeições originais e o complemento, disponível para ativação manual.
- O JSON nativo do AstroFit usa o esquema do [planejamento original](src/nutrition/original-plan.json). O objeto inclui `id`, `name`, `meals` e, opcionalmente, `foods`, `dayTotals`, `guidelines` e `source`.
- CSV de refeições usa `mealId,day,type,name,foodId,quantity,unit,measure,calories,carbs,protein,fat,total_calories,total_carbs,total_protein,total_fat`. Cada linha contém um item. Os dias usam índices de 0 a 6, começando na segunda-feira. Informe os totais originais na primeira linha de cada refeição quando existirem.
- CSV opcional de alimentos usa `id,name,quantity,unit,calories,carbs,protein,fat`. Também aceita `category,brand,description,measure,source`.
- CSV opcional de porções usa `foodId,quantity,unit,measure,calories,carbs,protein,fat`. Use o identificador do alimento no CSV complementar e a mesma unidade de referência.

O CSV aceita vírgula ou ponto e vírgula como delimitador. Use UTF-8 e preserve a mesma unidade em toda referência a um alimento. Quando os nutrientes de um item forem omitidos, será usada a porção exata cadastrada ou o valor proporcional. Se forem declarados no arquivo, informe os quatro campos para preservar a referência original.

## Fluxos rápidos

- **Início** reúne calorias, macros, hidratação e quatro refeições. O primeiro volume configurado em **Configurações → Hidratação** vira o atalho de água.
- **Cardápio** registra a refeição da data selecionada em um toque. Abra o card para ver ingredientes, ajustar, substituir, favoritar ou usar em outra data. Registros novos podem ser desfeitos na mensagem de confirmação.
- **Diário** oferece registro rápido de alimentos e acesso direto ao montador. No celular, o montador mantém o total e o botão de registro na parte inferior.
- **Compras** abre no checklist. Os detalhes ficam no item, o orçamento e o histórico em **Opções da lista**, e estoque, rendimentos e receitas em **Opções de compras**.
- No celular, **Mais** reúne as telas complementares, incluindo **Marmitas** e **Orientações da nutri**. As ferramentas de importação, exportação e backup ficam em seções expansíveis de **Configurações**.

## Meu Cardápio

- Abra **Cardápio → Meu cardápio** e selecione a data. Adicione ou substitua refeições em um toque. No desktop, expanda a biblioteca para arrastar uma refeição até o horário correspondente. A busca e os filtros incluem todas as versões importadas e as refeições salvas no montador.
- Abra uma refeição planejada para ajustar ingredientes e porções, adicionar complementos ou fixá-la para as sugestões. Os totais personalizados somam os snapshots dos ingredientes e dos complementos. Os totais declarados continuam disponíveis no cardápio original.
- No modo **Semanal**, consulte o preenchimento dos sete dias e escolha um dia para editar. Em **Gerenciar planejamento**, copie dias, duplique semanas, importe os dias disponíveis do cardápio original ou limpe a data. Em **Modelos**, salve, aplique, edite, duplique ou exclua um dia ou uma semana reutilizável.
- **Sugerir meu cardápio** compara combinações com as metas configuradas de energia e macronutrientes. As refeições fixadas e os extras entram no cálculo. Alimentos disponíveis e restrições são opcionais e comparados por termos aos nomes cadastrados. A busca usa todas as combinações em bibliotecas menores e limita as combinações parciais quando o espaço de busca é grande. A tela mostra até três resultados e suas diferenças para as metas.
- **Início** usa o plano personalizado da data quando existe e permite alternar para o original. Use **Registrar** para lançar o consumo no diário. Em **Compras** e **Marmitas**, escolha a origem ao gerar um planejamento.

O AstroFit guarda dias personalizados, favoritos e modelos na chave `fitness-app`. A biblioteca é reconstruída a partir dos cardápios e das refeições salvas. O backup JSON inclui os novos dados e a restauração também aceita backups anteriores.

## Lista de compras e marmitas

Abra **Compras** no menu. Gere uma lista pelo cardápio original ativo ou pelo personalizado, ou crie uma lista manual. O gerador aceita hoje, amanhã, dias específicos da semana atual, semana completa e um período personalizado de até 366 dias. Marque as refeições desejadas e informe de 1 a 99 repetições por refeição. Dias sem refeições ficam fora dos cálculos. A mesma seleção de origem está disponível em **Marmitas**.

- **Consumo e compra.** A quantidade prevista é agrupada pelo identificador do alimento e pela unidade. Cadastre quanto uma quantidade comprada rende ou os ingredientes e o rendimento final de uma receita. A lista sinaliza a quantidade de compra quando falta essa referência. Receitas usam os ingredientes informados diretamente, sem expansão recursiva.
- **Tenho em casa.** A lista abate primeiro o estoque preparado. Depois de aplicar os rendimentos, o estoque de compra é compartilhado entre os itens de mesmo alimento, unidade e estado. O saldo cadastrado é atualizado manualmente. Gerar uma lista ou marcar uma compra não altera o estoque.
- **Checklist e histórico.** As listas são salvas ao gerar, com nome, datas, quantidades, valores, observações e marcações. O histórico permite editar, duplicar e excluir. Mudanças futuras no cardápio, nos rendimentos ou no estoque são usadas nas próximas listas geradas. O orçamento usa os preços informados e arredonda a compra por embalagem para cima.
- **Marmitas.** Selecione almoços e jantares para ver o total de preparações e ingredientes cadastrados, os nutrientes por marmita e o checklist individual. Marcar como preparada só atualiza o planejamento.
- **Compartilhamento.** Copie o texto, abra-o no WhatsApp, exporte em CSV ou imprima. O compartilhamento nativo aparece em navegadores compatíveis. A visualização em texto permite copiar manualmente quando o navegador não oferece acesso à área de transferência.

Os novos dados ficam em `shopping` dentro da chave `fitness-app`, com estoque, rendimentos e receitas, listas e planejamentos de marmitas. O backup JSON inclui essas coleções. Backups anteriores são restaurados com as coleções de compras vazias. As demais coleções continuam no formato já utilizado pelo aplicativo.

### Publicar a atualização na Vercel

1. Execute `npm ci`, `npm test`, `npm run lint`, `npm run build` e `npm run test:browser` na pasta do AstroFit.
2. Envie as alterações para o repositório Git ligado ao projeto existente na Vercel. Use uma branch de teste para revisar o Preview, depois integre na branch configurada como produção.
3. Confirme o preset **Vite**, o comando de build `npm run build` e a saída `dist`. A raiz é a pasta que contém o `package.json`. Se o repositório contiver a pasta `AstroFit` no nível abaixo da raiz, configure-a como **Root Directory**.
4. Confira a atualização no mesmo domínio de produção. Um domínio de Preview tem armazenamento local separado. Use o backup JSON para testar uma cópia dos dados em outro domínio.

[Documentação do Vite na Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Deployments via Git](https://vercel.com/docs/git)

## Testes de navegador

`npm.cmd test` verifica os dados originais e o domínio com o executor nativo do Node. O roteiro adicional percorre o build no Microsoft Edge nas larguras de 320, 390, 768 e 1.440 px:

```powershell
npm.cmd run build
npm.cmd run test:browser
```

Use `ASTROFIT_BROWSER=chrome` no ambiente para executar o roteiro no Google Chrome.
