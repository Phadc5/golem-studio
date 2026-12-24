# Política de assinatura de código — Golem Studio

Este documento descreve como o Golem Studio pretende assinar seus
executáveis do Windows usando o programa gratuito da
[SignPath Foundation](https://signpath.org/) para projetos de código
aberto, e quais controles valem para qualquer assinatura feita em nome do
projeto.

## Papéis

- **Mantenedor e aprovador**: Pedrão_PH (conta GitHub `Phadc5`), autor do
  projeto. É a única pessoa autorizada a aprovar uma assinatura e a
  publicar versões.
- **Contribuidores**: qualquer pessoa pode propor código por pull request,
  mas contribuição não dá direito de assinar nem de publicar.
- **Assinatura**: feita somente pelo serviço da SignPath Foundation, a
  partir de artefatos gerados pelo GitHub Actions deste repositório
  (`.github/workflows/build.yml`). Nenhuma chave privada fica em computador
  pessoal nem neste repositório.

## Regras

1. Só é assinado artefato construído a partir do código-fonte público deste
   repositório, em execução rastreável do GitHub Actions (commit e log
   públicos).
2. Cada assinatura exige **aprovação manual** do mantenedor no SignPath,
   conferindo versão, commit de origem e resumo (SHA-256) do artefato
   antes de aprovar. Nada é assinado automaticamente.
3. A conta do mantenedor (GitHub e SignPath) usa **autenticação em dois
   fatores (2FA)** ativada.
4. O manifesto de atualização (`atualizacao.json`) e o pacote publicado só
   são alterados pelo mantenedor, e o aplicativo confere o SHA-256 do
   pacote antes de aplicar a atualização.
5. Se houver suspeita de comprometimento de conta ou de artefato, a
   assinatura é pausada, o caso é investigado e, se necessário, a revogação
   é solicitada à SignPath Foundation antes de qualquer nova publicação.
6. Esta política vale também para outros aplicativos de código aberto do
   mesmo mantenedor que usem o mesmo programa de assinatura.

## Estado atual

O pedido de adesão à SignPath Foundation está em preparação. Enquanto a
assinatura não estiver ativa, os executáveis são distribuídos sem
assinatura e o Windows pode mostrar o aviso do SmartScreen — as instruções
para o usuário estão no [README](README.md).
