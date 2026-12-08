# Secretaria Online 2 (SO2)

Plataforma digital da secretaria acadêmica do **SEPT/UFPR**. Este é o repositório oficial do TCC.

O SO2 não substitui o juízo de docentes, comissões ou secretaria. Ele garante trilha de auditoria, integridade de dados e automação de trâmites repetitivos.

**Onde estamos:** o mapa 1–36 está fechado na web. O Expo cobre aluno e egresso (login, início, solicitações, presença, formativas, estágio, TCC, certificados e contato). Secretaria, coordenação, CAAF, COE e admin ficam na web.

Circuito demonstrável: login → primeiro acesso (senha + LGPD) → `/inicio` do aluno → solicitação + deep-link ao professor → presença **QR\|SECRET × SINGLE\|DUAL** → formativa (`PENDENTE_CONFIRMACAO` → aluno confirma → `AGUARDANDO_CAAF`) → CAAF aprova → certificado oficial (PDF + hash + ED25519) → `/certificados` + F0.7. Secretaria (`patricia.souza`) opera o CRUD de TADS, estágios e TCCs; aluno/professor/CAAF não veem Cursos. Egresso (`mariana.duarte`) entra em `/egresso/inicio` e reemite o PDF com o mesmo hash; `joao.almeida` não entra em `/egresso/**`.

### CAAF e COE (o que são)

São **comissões acadêmicas do SEPT**, não “papéis de tela”. O SO2 não substitui o juízo delas: só registra o parecer, a trilha e (quando a regra manda) emite o certificado. Fonte: glossário e RF-F3-004 / RF-F4-001 / RF-F3-005 / RF-F4-002 em [`docs/tcc-docs.md`](docs/tcc-docs.md).

| Sigla | Nome | O que decide | Neste repo |
|---|---|---|---|
| **CAAF** | Comissão de Atividades Acadêmicas Formativas | Avalia e **valida horas** de atividades formativas (oficina, evento, comprovante). Aprovar dispara certificado oficial. Indeferir exige parecer. | Fila individual **feita** (`helena.prado`, `/formativas?to=me`, cap `formative.review`). Pool/lote F4.1 **feito** (`/comissoes/caaf`). Lote só aprova item cuja **presença já foi validada** pelo sistema. |
| **COE** | Comissão de Estágios | Acompanha estágio curricular: **atribui orientador** e emite parecer **por documento**. | Pool F4.2 **feito** (`/comissoes/coe`, só atribuição). Parecer continua **sempre individual** (9.1). Sem “aprovar estágio em lote”. |

**CAAF ≠ COE.** Formativa/horas/certificado é CAAF. Estágio/TCE/relatório/orientador é COE. Um professor pode estar nas duas (caps diferentes); a UI não decide isso por `user.role`.

No fluxo do aluno, `AGUARDANDO_CAAF` significa: a formativa já existe (em geral depois de presença **COMPLETA** + confirmação) e espera o parecer da comissão. Sem aprovação da CAAF não há hora validada nem PDF oficial.

---

## Documentação (fonte de verdade)

Nesta ordem. Se divergirem, não invente regra de negócio.

| Onde | Para quê |
|---|---|
| [`docs/tcc-docs.md`](docs/tcc-docs.md) | Requisitos (RFs/RNFs), atores, regras de negócio. |
| [`docs/telas-figma.md`](docs/telas-figma.md) + [`docs/telas/`](docs/telas/) | Mapa de rotas F0–F8 e detalhe de cada tela. |
| Este README | Estado do **repo**: o que está no ar, como subir, o que não abrir. |
| [`docs/auditoria-fundacao.md`](docs/auditoria-fundacao.md) | Detalhe da fundação/P0/itens 1–8 e dívida consciente. |
| [`.cursorrules`](.cursorrules) e [`.cursor/rules/`](.cursor/rules/) | Convenções (nomenclatura, Clean Architecture, proibições). |
| [`.env.example`](.env.example) | Variáveis. Não commite `.env` nem chaves JWT. |

Swagger só fora de produção: `http://localhost:8080/swagger-ui`. OpenAPI: `/v3/api-docs`.

---

## Onde estão as coisas

```
TCC-SecretariaOnline2/
├── backend/                 API Kotlin + Spring Boot 3 + JVM 21 (Maven)
│   └── src/main/kotlin/br/ufpr/sept/so2/
│       ├── shared/          RFC 7807, Security, CORS, UUID v7, VOs
│       └── modules/         Um bounded context por pasta
├── frontend-react/          Portal oficial (React 18 + Vite + TypeScript)
├── frontend-react-native/   Expo aluno/egresso (P0 + P2: formativas, estágio, TCC, certificados)
├── docs/
├── docker-compose.yml       Outro Postgres em :5432 — ver “Como subir”
├── .env.example
└── .cursorrules
```

**Não use** pasta `frontend/` Angular. Não é a stack deste repo.

### Módulos hoje

Pacote `br.ufpr.sept.so2`. Clean Architecture; módulos conversam por ports.

| Módulo | O que faz hoje |
|---|---|
| `shared/` | RFC 7807, CORS, Security, `Grr`/`Email`/`Cpf`, `Uuids.v7()` |
| `publico` | `GET /publico/contato` |
| `academico` | CRUD curso, disciplina, aluno (GRR, sem `idade`), período letivo **global** (sem sobreposição, sem `id_curso`). FGAC (`course.manage` / `subject.manage` / `user.manage_students` / `calendar.manage`) + escopo `curso_secretario` ∪ `idCoordenador` (`CursoEscopoPort`). Seed TADS 120 h |
| `iam` | Login, refresh, logout, primeiro acesso + LGPD, recuperação via Outbox despachada. JWT RS256 15 min; cookie `so2_refresh`; senha só Argon2id. JWT de deliberação (72 h). Autogestão `GET`/`PATCH /me`, senha, sessões e preferências (V021) |
| `solicitacoes` | Motor `RequestType` + `form_schema` + `workflow_json`. Seeds `DECLARACAO_SIMPLES` e `AUTORIZACAO_IMAGEM`. Protocolo público. Fila, abertura interna (`onBehalfOf`) e lote de imagem |
| `presenca` | Evento + Proof of Stay **QR\|SECRET × SINGLE\|DUAL**. Segredo em claro só na host-session. Sem geofence |
| `bff` | `GET /bff/dashboard/aluno`, `/professor` e `/secretary` (agrega; degrada por bloco). Escopo da secretaria em `CursoEscopoPort` |
| `formativas` | Gatilho na mesma TX da presença **COMPLETA**. Aluno confirma; CAAF aprova/indefere (individual) + pool/lote F4.1. Aprovar emite certificado |
| `certificados` | Emissão só pelo sistema na aprovação CAAF. PDF no MinIO (`storage_key`). SHA-256 + ED25519 + F0.7. Sem upload oficial |
| `comunicacao` | Hub F1.6/F3.8, dispatcher Outbox → SMTP (Mailpit) e templates F7.5 (revisão `CURRENT`). Sem template, o tipo no-op fecha `SENT` sem e-mail |
| `estagio` | Estágio do aluno + parecer **individual** do orientador (`internship.view_own` / `internship.review`) + pool COE (só atribuição). PDF no MinIO. Sem lote de parecer |
| `tcc` | TCC do aluno + avaliação individual + cadastro F5 (`tcc.manage`). PDF no MinIO. Sem lote, sem certificado de conclusão |
| `coordenacao` | F6.1 `GET`/`PATCH /coordenacao/cursos/{id}/config` (`course.config` + `idCoordenador`). F6.2 via `modules/reports` |
| `egresso` | F2.1 `GET /egressos/me` + reemissão (`alumni.view_own`). F5.10 `GET /egressos` (`alumni.list`) + CSV síncrono. Diploma/colação preenchidos após F5.11 |
| `diplomas` | F5.11 colação em lote, entrega física e PDF no MinIO (`diploma.register`). Escopo `curso_secretario` no use case: `403` com `cursoId` explícito fora, `404` por id |
| `reports` | F6.2 `GET /reports/coordinator` + F5.18 `GET /reports/secretary` |
| `arquivos` | Porta S3-compatível (MinIO/dev). Upload server-side + download por URL pré-assinada (TTL 15 min). Sem antivírus/versionamento |
| `atendimentos` | F5.13 + F1.20. Registro imutável (`service_record.create`) + ciência do aluno (`service_record.view_own`). Anexo PDF ≤ 10 MB no MinIO. Sem fila/SLA/agendamento |
| `importacao` | F5.16 + F5.17. Jobs `/importacoes` e `/exportacoes` (sem RabbitMQ). Validação e geração depois do commit |
| `auditoria` | F7.7. Leitura de `audit_log` (`audit.read`). O append continua na porta do `iam`; o adapter JPA mora aqui |
| `busca` | F8.1. `GET /search?q=` em aluno, solicitação, evento e usuário, cada um no escopo da capability |
| `suporte` | F8.2. `GET /suporte/faq`. O ticket é `POST /requests` com `SUPORTE_TECNICO` |

### Flyway (imutável)

`backend/src/main/resources/db/migration/`. **Não edite** migration já aplicada. **Próxima = V035.**

| Versão | Conteúdo |
|---|---|
| V001 | Extensões Postgres |
| V002 | Acadêmico (`curso`, `disciplina`, `aluno`, `periodo_letivo`) |
| V003 | IAM (`usuario`, authorities, refresh, outbox, `audit_log`) |
| V004 | Solicitações |
| V005 | Presença (`evento`, `presenca`) |
| V006 | `evento.id_anfitriao` |
| V007 | Formativas |
| V008 | Parecer CAAF em `formativa` |
| V009 | Certificados (`bytea` legado; UNIQUE `id_formativa` / `hash_sha256`) |
| V010 | Outbox dispatcher (`last_error`, `processed_at`) |
| V011 | `curso_secretario` (N:N; PK `id_curso`+`id_usuario`) |
| V012 | Estágio (`estagio`, `estagio_documento`, `estagio_parecer`). PDF legado em `bytea` |
| V013 | TCC (`tcc`, `tcc_membro`, `tcc_avaliacao`). PDF legado em `bytea`. Um `ATIVO` por aluno |
| V014 | F6.1 (`curso_configuracao` + `elegibilidade_horas`). Horas mínimas continuam em `curso` |
| V015 | Pool COE (`coe_membro` + `estagio.id_orientador` opcional). Sem tabela genérica de comissão |
| V016 | `usuario.nome` (F7.1) |
| V017 | Pool CAAF (`comissao_membro` genérico + `formativa.id_responsavel`) |
| V018 | `storage_key` em certificado/estágio_documento/tcc; bytea opcional (migração → MinIO) |
| V019 | `diploma` (colação, entrega, `storage_key`; UNIQUE por aluno e por número) |
| V020 | `solicitacao.deliberador_id` (atribuição da fila F5.2) |
| V021 | Perfil (`nome_social`, `telefone`, `identidade_genero`, `foto_storage_key`), `refresh_token.user_agent`, `notificacao_preferencia` |
| V022 | Comunicação (`turma`, `turma_aluno`, `comunicacao`, `comunicacao_entrega`) |
| V023 | `formativa.storage_key`, `formativa.id_tipo_atividade`, `tipo_atividade_formativa` |
| V024 | Atendimento (`atendimento_categoria`, `atendimento`) |
| V025 | `evento.id_curso` (nulo no evento do professor) |
| V026 | Importação (`import_job`, `import_linha`, `alocacao_professor`) |
| V027 | Exportação (`export_job`) |
| V028 | `audit_log.payload_antes` e `payload_depois` (a tabela da V003 não é recriada) |
| V029 | Reentrega do Outbox |
| V030 | Perfis FGAC (`authority`, `perfil`, `perfil_authority`, `usuario_perfil`) |
| V031 | Versão imutável de `tipo_solicitacao` |
| V032 | Template de comunicação + revisão |
| V033 | Índices `pg_trgm` da busca (a extensão já nasce na V001) |
| V034 | FAQ + tipo `SUPORTE_TECNICO` |

### Frontend — pastas

`frontend-react/src/`

| Pasta | Uso |
|---|---|
| `pages/secretaria/` | CRUD F5.6–F5.9 + cadastro F5 de estágio/TCC + diplomas, estatísticas, atrasados, atendimentos, egressos, eventos, autorizações de imagem, importações e exportações |
| `pages/admin/` | Usuários, audit-log, jobs, perfis, autoridades, tipos de solicitação e templates |
| `pages/suporte/` | FAQ e ticket (`/suporte`), qualquer sessão |
| `pages/aluno/`, `pages/inicio/`, `pages/professor/` | Aluno, BFF `/inicio`, hospedeiro |
| `pages/perfil/` | F1.3–F1.5 perfil, segurança e notificações |
| `pages/solicitacoes/`, `pages/formativas/`, `pages/estagios/`, `pages/tccs/`, `pages/publico/` | Fila/deliberar, CAAF, estágio, TCC, F0 |
| `pages/coordenacao/` | F6.1 `/coordenacao/cursos/:id/configurar` |
| `pages/comissoes/` | F4.2 `/comissoes/coe` (só atribuição) + F4.1 `/comissoes/caaf` (atribuir + lote presença) |
| `layouts/` | `AuthLayout` (F0) e `AppLayout`. Nav: `useActions(links)` |
| `hooks/useActions.ts` | Botão só se existir `_links` |
| `api/` | Access token **só em memória** (nunca `localStorage`) |

Rotas planas `/cursos` → `/secretaria/cursos` (redirect temporário). Em geral a UI **não** repete o prefixo da API. Exceção: `/formativas`, `/estagios`, `/tccs`, `/coordenacao` e `/comissoes` são SPA e API — o proxy devolve `index.html` quando `Accept` inclui `text/html`. `/certificados` (SPA) e `/certificates` (API) não colidem.

---

## Stack e regras que não dobram

| Camada | Tecnologia |
|---|---|
| Backend | Kotlin + Spring Boot 3 + JVM 21 + Maven + PostgreSQL 16 + Flyway |
| Web | React 18 + Vite + TypeScript + TanStack Query. CSS próprio. **Sem Tailwind** |
| Mobile | React Native + Expo, **mesma API**. NativeWind no mobile **não** autoriza Tailwind em `frontend-react/` |
| IDs / senha / erros | UUID v7. Senha só Argon2id. RFC 7807 |
| Autorização | Capability `dominio.acao` + `_links` HATEOAS. Nunca `hasRole` / `ROLE_*` / `user.role` |
| Lombok / Angular | **Proibidos** |

Login: `@ufpr.br`, e-mail pessoal ou GRR (`GRR` + 8 dígitos). `senhaAlterada = false` bloqueia até senha forte + aceite LGPD. Access token só em memória. Flyway imutável. Certificado oficial só gerado pelo sistema. Presença sem geofence, trust score ou aula SIGA.

---

## APIs entregues

| Prefixo | Auth | Função |
|---|---|---|
| `/auth/*` | Misto (login anônimo; `me` autenticado) | IAM. `GET /auth/me`._links = rotas de **UI** (menu). Sem `/bff/menu` |
| `/me` | JWT + `user.update_own_profile` | F1.3–F1.5. `GET`/`PATCH /me` (merge parcial; GRR e e-mail institucional ignorados). `POST /me/foto` multipart (server-side, URL pré-assinada). `PATCH /me/password` (senha atual; 401 não troca o hash). `GET /me/sessions` + `DELETE` só com `_links.encerrar`. `GET`/`PATCH /me/notifications` (e-mail e in-app, DND, digest). Sem cap → 403. Anônimo → 401 |
| `/communications` | JWT + `communication.read` / `communication.publish_class` | F1.6 + F3.8. `GET /communications` (aba, `lido`, `tipo`). `POST /{id}/read` só do destinatário. `GET /communications/audiencias` + `POST /communications` (turma ou curso; Outbox na mesma TX). Sem cap → 403. Audiência fora do escopo → 422. Anônimo → 401. Sem `system.broadcast` |
| `/publico/**` | Anônimo | Contato; protocolo; verificação de certificado |
| `/academico/**` | JWT + capability da tela | CRUD. Anônimo → 401. Sem cap → 403. Fora do escopo (curso) → 404. GRR/e-mail malformado → 422 `validation-error`. `_links.disciplinas` só com `subject.manage`. Períodos: `calendar.manage` all-or-nothing |
| `/request-types`, `/requests/**` | JWT + `request.*` / `image_authorization.review` (**não** anônimo) | Motor. Inbox `?canDeliberate=true`. Fila do curso (`request.view_curso`) com `?slaBreached` e `slaStatus`. CSV `?format=csv`. `PATCH /requests/bulk` (atribuição). `POST /requests` com `onBehalfOf` (`request.internal_open`). `GET /requests?tipo=AUTORIZACAO_IMAGEM`. `PATCH /requests/bulk-deliberate` (lote de imagem; não mistura com a atribuição) |
| `/events` | JWT + `attendance.*` / `event.manage` / `event.host` / `event.view_curso` | Presença v4.1 (QR\|SECRET × SINGLE\|DUAL). `GET ?escopo=cursos`, `PATCH`/`DELETE /{id}` (secretaria). Professor: `?mine=true` sem curso |
| `/bff/dashboard/aluno` | JWT + `dashboard.view_own` + (`attendance.view_open` **ou** `request.view_own`) | Dashboard agregado (HTTP 200; degrada por bloco) |
| `/bff/dashboard/professor` | JWT + `dashboard.view_self_professor` | Dashboard agregado do professor (HTTP 200; degrada por bloco; CAAF só com `formative.review`) |
| `/bff/dashboard/secretary` | JWT + `dashboard.view_secretary` | F5.1 da secretaria. KPIs, fila ≤ 10, SLA e agenda do dia, só cursos de `curso_secretario`. Sem curso → 403. Sem cap → 403. QuickTiles só por `_links` (importações e exportações só com a cap) |
| `/formativas` | JWT + `formative.view_own` / `confirm_own` / `submit` / `review` | Lista do aluno. `POST` multipart (`formative.submit`) nasce `AGUARDANDO_CAAF` origem `COMPROVANTE`. `_links.nova` só com `formative.submit`. Lote só em `/comissoes/caaf` e só `PRESENCA_VALIDADA`. Aprovar emite certificado |
| `/certificates` | JWT + `certificate.view_own` | Lista/download do dono. Sem POST. Outro aluno → 404 |
| `/estagios` | JWT + `internship.view_own` / `internship.review` / `internship.manage` | `?aluno=me`, fila `?canReview=true`, escopo `?escopo=cursos` + `POST`/`PUT` (`internship.manage`). Upload PDF, parecer individual, `POST /{id}/encerrar`. Sem lote. Outro aluno, orientador alheio ou fora do escopo → 404 |
| `/tccs` | JWT + `tcc.view_own` / `tcc.review` / `tcc.manage` | `?aluno=me`, fila `?canReview=true`, escopo `?escopo=cursos` + `POST`/`PUT` (`tcc.manage`). Upload PDF, avaliação individual. Sem lote e sem certificado. Outro aluno ou banca alheia → 404 |
| `/diplomas` | JWT + `diploma.register` | Colação em lote, entrega física e PDF. `cursoId` explícito fora do escopo, ou ator sem curso vinculado → 403. Diploma por id fora do escopo ou inexistente → 404 (a mesma resposta). Sem cap → 403 |
| `/atendimentos` | JWT + `service_record.create` / `service_record.view_own` | F5.13 + F1.20. `POST` multipart (PDF ≤ 10 MB). `GET ?aluno=me`. `POST /{id}/acknowledge`. Categorias em `GET /atendimentos/categorias`. Sem PATCH/DELETE do registro. Aluno fora do escopo → 404. Sem cap → 403. Anônimo → 401 |
| `/egressos` | JWT + `alumni.list` / `alumni.view_own` | Lista F5.10 (`alumni.list`, filtros curso/ano/situação, `?format=csv` síncrono). Painel F2.1 em `/egressos/me`. Sem `_links.novo`. Fora do escopo → 403. Sem cap → 403. Anônimo → 401 |
| `/coordenacao/cursos/{id}/config` | JWT + `course.config` **e** `idCoordenador = usuarioId` | GET/PATCH F6.1. Sem `course.manage`. Outro curso → 403. Anônimo → 401. Sem `/courses/{id}/config` |
| `/reports/coordinator` | JWT + `report.view_coordinator` | F6.2 do coordenador. Outro curso ou nenhum curso coordenado → 403. Sem cap → 403 |
| `/reports/secretary` | JWT + `report.view_secretary` | F5.18 da secretaria (`curso_secretario`). Fora do escopo ou sem curso vinculado → 403. Sem cap → 403 |
| `/admin/usuarios` | JWT + `user.manage_all` | F7.1 CRUD. `POST /{id}/reset-senha` exige `user.reset_password`. `GET`/`PUT /{id}/perfis` exige `iam.manage_roles`. Sem cap → 403 |
| `/admin/outbox` | JWT + `system.observe` | F7.6. `GET` (status, tipo) + `POST /{id}/reentrega`. UI em `/admin/jobs`. Sem cap → 403. Anônimo → 401. SENT → 409 |
| `/admin/perfis` | JWT + `iam.manage_roles` | F7.2 CRUD. Perfil de sistema sem `_links.excluir`. Com usuário ativo → 422 `role-in-use`. Nome duplicado → 409. Sem cap → 403. Anônimo → 401 |
| `/admin/autoridades` | JWT + `iam.manage_authorities` | F7.3. `GET`, `PATCH /{nome}` (só descrição), `PUT /matriz` (substitui o conjunto numa TX). Sem cap → 403. Anônimo → 401 |
| `/admin/tipos-solicitacao` | JWT + `request_type.manage` | F7.4. `POST`, `PATCH /{id}`, `POST /{id}/publicar`, `DELETE /{id}` só DRAFT sem histórico. JSON inválido → 422 antes da TX. Sem cap → 403. Anônimo → 401 |
| `/admin/templates-comunicacao` | JWT + `communication.manage_templates` | F7.5. A spec cita `/communication-templates`; o path real é este (a UI fica na mesma rota). `POST` cria cabeçalho + revisão 1 `CURRENT`. Nome duplicado → 409 antes da TX. `POST /{id}/revisoes` arquiva a anterior e grava N+1. `variaveis[]` e `revisoes[]` vêm no `GET /{id}`. Sem cap → 403. Anônimo → 401 |
| `/search` | JWT válido | F8.1. `GET ?q=`. Grupos `alunos`, `solicitacoes`, `eventos`, `usuarios`. Sem `user.manage_all` a lista de usuários vem vazia e a tabela não é lida. Aluno (`request.view_own`) só vê o próprio cadastro e as próprias solicitações. Zero hits → 200. Anônimo → 401 |
| `/suporte/faq` | JWT válido | F8.2. Leitura, sem filtro por perfil. O ticket não tem `POST /support/tickets`: nasce em `POST /requests` com `tipoCodigo=SUPORTE_TECNICO` e protocolo `PROT-…`. 4º ticket na hora → 429 `rate-limit` + `Retry-After`. Anônimo → 401 |
| `/importacoes` | JWT + `import.run` | F5.16. `GET /modelos/{kind}` devolve o CSV na hora. `POST /{kind}` multipart cria o job (201). `GET /{id}` faz o preview. `POST /{id}/confirmar` só com `errorCount = 0`. Arquivo > 20 MB → 422. Sem cap → 403. Anônimo → 401. Sem `/imports` |
| `/exportacoes` | JWT + `export.run` | F5.17. `POST /{kind}` devolve **202** com status `PROCESSANDO` (o arquivo não vem no corpo). `GET /{id}/download` só com `_links.download` (URL pré-assinada, TTL 15 min). Sem cap → 403. Anônimo → 401. Sem `/exports` |
| `/audit-log` | JWT + `audit.read` | F7.7. `GET` com ator, ação, de e até. Página 50, `timestamp DESC`. `payloadAntes` e `payloadDepois` na lista. Sem PATCH/DELETE (405). Sem cap → 403. Anônimo → 401 |
| `/iam/usuarios` | JWT + `user.manage_all` **ou** `course.manage` | Picker (nome, e-mail, GRR) para vínculos da F5.7. Sem essas caps → 403 |
| `/comissoes/coe` | JWT + `internship.review` | Pool F4.2: KPIs + não atribuídos + “comigo”. `POST /comissoes/coe/atribuicoes` `{ estagioId, assigneeId }`. Sem cap → 403. Estágio fora do curso da comissão → 404. Sem parecer em lote |
| `/comissoes/caaf` | JWT + `formative.review` | Pool F4.1: KPIs + não atribuídas + “comigo”. `POST /atribuicoes` `{ formativaId, assigneeId }`. `POST /lote` `{ ids, decisao: APROVADA }` só `PRESENCA_VALIDADA`. Sem cap → 403. Cross-curso → 404 |
| `/.well-known/jwks.json` | Anônimo | Chave pública ED25519 (par separado do RSA do JWT) |

JSON camelCase. Datas ISO-8601 UTC. Listagens `Pageable` (20 / máx. 100) com `_links`.

---

## Fatias (1–36)

Ordem de dependência real — um bounded context por fatia. O mapa F0–F8 do Figma descreve o produto; **não é cronograma**. O contrato de cada API está na tabela acima; o ensaio por conta está no smoke.

| # | Fatia | Depende de | Entrega / estado | Fora desta fatia |
|---|---|---|---|---|
| 1 | Formativas via presença | P0 | **Feito** — V007; gatilho na TX de presença `COMPLETA`; aluno confirma/cancela; BFF soma `APROVADA` | CAAF/certificado (3, 5), lote |
| 2 | Deliberação do motor | P0 | **Feito** — `POST /requests/{id}/transitions` + fila `?canDeliberate=true`; UI `/solicitacoes?to=me` | Lote, F3.1, FORWARD, novo RequestType |
| 3 | CAAF individual | 1 | **Feito** — `AGUARDANDO_CAAF` → `APROVADA`/`INDEFERIDA`; seed `formative.review`; fila `?canReview=true` | Lote/F4.1 (14), filtro por comissão, COE, comprovante |
| 4 | Presença v4.1 (QR / `SECRET_DUAL`) | P0 | **Feito** — quatro modos no mesmo motor; janelas ao vivo 15 min | Janelas pré-agendadas, lista de inelegíveis, câmera Expo |
| 5 | Certificados oficiais + F0.7 | 3 | **Feito** — V009; emite na aprovação CAAF; PDF + SHA-256 + ED25519 + JWKS + F0.7 | MinIO (15), CA-04, revogação; reemissão egresso no 9.3 |
| 6 | Dispatcher do Outbox + SMTP + deep-link | 2 | **Feito** — at-least-once + Mailpit; `?token=` exige sessão; JTI na TX | Hub F1.6 (23), F3.8, F7.5, push |
| 7 | FGAC acadêmico + nav | P0 | **Feito** — fecha `/academico/**` e a nav; **não** é o portal admin F7 | F7 completo, claim `cursoIds`, F5.2 (20) |
| 8 | Cliente Expo (React Native) | P0 | **Feito** — P0 aluno na mesma API; web intacta | FCM, Expo web; Mobile P2 no 18 |
| 9.1 | Estágio + parecer individual | 8 | **Feito** — seed, upload PDF, parecer um a um, arquivar | Pool COE (9.5), lote, cadastro F5 (10) |
| 9.2 | TCC + avaliação individual | 8 | **Feito** — seed, upload PDF, parecer um a um | Certificado de conclusão, lote, cadastro F5 (12) |
| 9.3 | Egresso (F2) | 5 | **Feito** — painel read-only e reemissão do mesmo PDF | Diploma/colação (16), lista egressos (26) |
| 9.4 | F6.1 configuração do curso | 7 | **Feito** — horas, calendário 15/18, banca e regimento | F6.2 (17) |
| 9.5 | Pool COE (F4.2) | 9.1 | **Feito** — atribuir (self/colega/lote); parecer continua individual no 9.1 | Lote CAAF (14), parecer em lote (proibido) |
| 10 | Cadastro F5 de estágio (RF-F1-007) | 9.1, 9.5 | **Feito** — `POST`/`PUT /estagios` (`internship.manage`), aluno via `GET /academico/alunos`, `id_orientador` nulo, UI `/secretaria/estagios` | Parecer/encerramento (9.1), lote, MinIO, TCC |
| 11 | F7.1 + F7.8 usuários e picker | 10 | **Feito** — CRUD `/admin/usuarios`, reset-senha, picker `GET /iam/usuarios`, seed `andre.vieira`, V016 `usuario.nome` | Perfis/matriz FGAC (32), jobs, auditoria, `cursoIds` no JWT |
| 12 | Cadastro F5 de TCC (RF-F1-008) | 11 | **Feito** — `POST`/`PUT /tccs` (`tcc.manage`), banca via picker, UI `/secretaria/tccs` | Certificado de conclusão, lote, MinIO |
| 13 | F3.1 BFF do professor | 9.1, 9.2 | **Feito** — `GET /bff/dashboard/professor`; `/inicio` deixa de ser 403 para professor puro | Dashboard secretaria (21), KPI de SLA, Expo |
| 14 | F4.1 pool + lote CAAF | 3, 9.5 | **Feito** — `GET`/`POST /comissoes/caaf`; lote só `PRESENCA_VALIDADA`; V017 | Indeferir em lote, comprovante manual (24) |
| 15 | MinIO + `modules/arquivos` | 10, 12 | **Feito** — MinIO + `modules/arquivos`, PDF com `storage_key` (V018), URL pré-assinada | Antivírus, versionamento, export assíncrona (29) |
| 16 | F5.11 diploma e colação | 15, 11 | **Feito** — V019, wizard `/secretaria/diplomas`, colação em lote, F2.1 preenchido, escopo por curso (`403` no `cursoId` explícito, `404` por id) | Lista/exportação de egressos (26) |
| 17 | F6.2 relatórios da coordenação | 9.4, 14, 16 | **Feito** — `GET /reports/coordinator` + `/coordenacao/relatorios` | Comparativo entre cursos, export, F5.18 (19) |
| 18 | Mobile P2 (Expo) | 9.1, 9.2, 9.3 | **Feito** — formativas, estágio, TCC, certificados e egresso no app; menu via `_links` | Deliberação/CAAF/F5 no app; FCM; Expo web |
| 19 | F5.18 estatísticas da secretaria | 17 | **Feito** — `GET /reports/secretary` + `/secretaria/estatisticas` | Export, materialização/cache de métrica |
| 20 | F5.2 + F5.5 fila central e atrasados | 2, 7 | **Feito** — `GET /requests` (`view_curso`, `slaBreached`, `slaStatus`), `PATCH /requests/bulk`, CSV, menu `fila-solicitacoes` + `atrasados`, V020 | Solicitação interna (28), editor RequestType (33), FORWARD |
| 21 | F5.1 dashboard da secretaria | 20, 13 | **Feito** — `GET /bff/dashboard/secretary` (`dashboard.view_secretary`); `/inicio` via rel `painel`; KPIs, fila, SLA e agenda | F6.2 já feito, kanban (P3), Redis, importações (29) |
| 22 | F1.3–F1.5 perfil, segurança e notificações | 11, 15 | **Feito** — `GET`/`PATCH /me` (`user.update_own_profile`), senha, sessões e preferência de canal/DND/digest | Push, hub (23), job de digest, SSO, Expo destas telas |
| 23 | F1.6 + F3.8 hub de comunicação | 6 | **Feito** — `GET`/`POST /communications` (inbox + comunicado Markdown via Outbox; V022) | Templates (34), push/FCM, digest |
| 24 | F1.11 formativa manual com comprovante | 15, 14 | **Feito** — `POST /formativas` (`formative.submit`) com upload; nasce `AGUARDANDO_CAAF` origem `COMPROVANTE` | OCR, validação automática de CH |
| 25 | F5.13 + F1.20 atendimentos | 11 | **Feito** — V024; `POST`/`GET /atendimentos` + ciência | Fila/SLA de atendimento, agendamento |
| 26 | F5.10 egressos (lista + CSV) | 16 | **Feito** — `GET /egressos` (`alumni.list`) + CSV síncrono | Exportação assíncrona (29), colação (já na 16) |
| 27 | F5.14 + F5.15 eventos da secretaria | 15 | **Feito** — V025; `/secretaria/eventos` no motor `/events`; `PATCH`/`DELETE` | Janelas pré-agendadas, lista ao vivo de inelegíveis |
| 28 | F5.3 + F5.12 solicitação interna e autorização de imagem | 20, 15 | **Feito** — `POST /requests` com `onBehalfOf`; `GET /requests?tipo=AUTORIZACAO_IMAGEM`; `PATCH /requests/bulk-deliberate` | RequestType pelo editor (33), FORWARD, kanban F5.19 |
| 29 | F5.16 + F5.17 importações e exportações | 15, 11 | **Feito** — V026/V027; `/importacoes` e `/exportacoes` (job 202 + URL pré-assinada) | RabbitMQ, agendamento recorrente, CSV síncrono de atrasados/egressos |
| 30 | F7.7 audit-log + módulo `auditoria` | 11 | **Feito** — V028; `GET /audit-log` (`audit.read`); append segue na porta do `iam` | Retenção/export; DELETE/PATCH na trilha; saúde/Grafana; jobs (31) |
| 31 | F7.6 Outbox e jobs | 30 | **Feito** — `GET /admin/outbox` + `POST /{id}/reentrega` (`system.observe`); UI `/admin/jobs`; V029 | Grafana (P3), fila externa, SlaBreachChecker |
| 32 | F7.2 + F7.3 perfis e matriz FGAC | 11, 30 | **Feito** — V030 `authority` + `perfil` + `perfil_authority` + `usuario_perfil`; `/admin/perfis` e `/admin/autoridades` | Claim `cursoIds` no JWT, editor de workflow (já na 33) |
| 33 | F7.4 editor de RequestType | 32 | **Feito** — V031 `tipo_solicitacao_versao`; `/admin/tipos-solicitacao`; publicação imutável | Migrar solicitação em voo, FORWARD, templates (34) |
| 34 | F7.5 templates de comunicação | 23, 33 | **Feito** — V032 `template_comunicacao` + revisão; `/admin/templates-comunicacao` (`communication.manage_templates`); dispatcher renderiza a revisão CURRENT | Push, A/B de mensagem |
| 35 | F8.1 busca global | 11, 30 | **Feito** — `GET /search?q=` por capability + paleta `Ctrl+K`; V033 índices `pg_trgm` | Índice externo, ranking semântico |
| 36 | F8.2 suporte e FAQ | 33 | **Feito** — V034 FAQ + `SUPORTE_TECNICO`; ticket em `POST /requests`; UI `/suporte` | Chat, base de conhecimento editável |

Duas observações sobre as fatias 10 e 12: a spec só diz que estágio e TCC são “registrados pela secretaria” (RF-F1-007 / RF-F1-008) e o mapa F0–F8 **não tem tela F5 para isso** — as rotas `/secretaria/estagios` e `/secretaria/tccs` são derivadas. São dois bounded contexts, por isso duas fatias; entre elas entra a 11 (banca de TCC precisa do picker de usuários).

**O mapa 1–36 está fechado.**

### Fora do escopo de banca / P3

Não conta como “falta para o TCC fechar”. Entra depois, ou nunca.

| Item | Por que fica fora |
|---|---|
| F7.9 saúde + Grafana | A própria spec marca RF-F7-007 como **P3**. O Actuator já está no ar (`health`, `info`, `metrics`; só `health` é `permitAll`) — falta apenas a tela |
| F5.19 kanban de tarefas | A tela é “P3 opcional”, atrás de feature flag `tasks.enabled`, e RF-F5-012 manda não bloquear o MVP |
| Expo web | RNF-POR-01. Exigiria origem CORS extra e `X-SO2-Client` em `allowedHeaders`; o item 8 cobre Expo Go, emulador e aparelho |
| FCM / push | O hub da fatia 23 entrega in-app e e-mail. Push é canal adicional, não requisito de circuito |
| Redis / Bucket4j distribuído | RNF-SEC-04. Rate limit segue em janela de memória no processo |
| ArchUnit + Testcontainers | Decisão, não bug: as ITs rodam em H2 com `ddl-auto: create-drop` e `flyway.enabled: false`. Nenhuma migration passa pelo Flyway no perfil `test`. A última no código é a V034 |
| Cookie nativo (B) | O item 8 ficou em **(A)** (body + SecureStore). Só reabre se alguém provar jar de cookie nativo ponta a ponta |
| HostPin persistente, claim `cursoIds`, CA-04 / `REVOGADO`, paginação da UI acadêmica, janelas pré-agendadas | Dívida de fundação: nenhuma bloqueia o circuito demonstrável |

Linha a linha, com evidência de arquivo e o “por que não agora” de cada item, continua em [`docs/auditoria-fundacao.md`](docs/auditoria-fundacao.md). Esta seção é a **ordem**; aquele arquivo é o **detalhe**.

---

## Como subir

Neste ambiente o Postgres do SO2 é o container **`so2_postgres_iam` na porta 5433**, banco `secretaria_dev` / usuário `secretaria`.

O `docker compose` deste repositório sobe **outro** Postgres em **:5432**, com outro histórico Flyway. **Não aponte a API para 5432.** O mesmo compose sobe o **Mailpit** (SMTP `:1025`, UI `:8025`) e o **MinIO** (API `:9000`, console `:9001`, bucket `so2`) — estes **são** do SO2.

Três abas no terminal do Cursor, na raiz do repositório. O `application.yml` já aponta para o banco da **5433**, Mailpit e MinIO. Não precisa exportar variável para o uso local.

```powershell
# Aba 1 — banco, Mailpit e MinIO (volta ao prompt)
.\dev.ps1 up

# Aba 2 — API :8080 (ocupa o terminal; parar com Ctrl+C)
.\dev.ps1 api

# Aba 3 — site :5174 (ocupa o terminal; parar com Ctrl+C)
.\dev.ps1 web

# Parar banco, Mailpit e MinIO
.\dev.ps1 down
```

`npm install` roda sozinho na primeira vez do `web`. Mobile, se for usar: `cd frontend-react-native; npm install; npx expo start`. Aparelho físico: `EXPO_PUBLIC_API_URL=http://<IP-LAN>:8080`.

O Postgres do `docker compose` na **5432** continua sendo outro banco. A API não usa essa porta.

Proxies Vite → `http://localhost:8080`: `/academico`, `/publico`, `/auth`, `/me`, `/bff`, `/requests`, `/request-types`, `/events`, `/atendimentos` (HTML → `index.html`), `/egressos`, `/importacoes`, `/exportacoes`, `/audit-log`, `/diplomas`, `/formativas` (HTML → `index.html`), `/estagios` (HTML → `index.html`), `/tccs` (HTML → `index.html`), `/certificates`, `/communications`, `/comissoes` (HTML → `index.html`), `/coordenacao` (HTML → `index.html`), `/reports`, `/admin` (HTML → `index.html`), `/search`, `/suporte` (HTML → `index.html`), `/iam`, `/.well-known`, `/v3`, `/swagger-ui`, `/actuator`. CORS: `http://localhost:5173` e `http://localhost:5174`. Nativo não passa por CORS. Expo web **não** entrou nesta fatia (sem origem extra e sem `*`).

```bash
cd backend && mvn -q test
cd frontend-react && npm test
cd frontend-react-native && npm test
```

Não é obrigatório rodar a suíte se 5433 + `:8080` + `:5174` já estiverem no ar. Reinicie a API depois de mudar o backend.

---

## Contas de desenvolvimento

Senha de todos: `TroqueEstaSenha1!` (só local; override `IAM_DEV_SEED_PASSWORD`).

**Login aceita só e-mail ou GRR** (`GRR` + 8 dígitos). `marina.costa` ou `joao.almeida` **sem** `@ufpr.br` não são identificadores válidos.

| Usuário | GRR | O que testa |
|---|---|---|
| `joao.almeida@ufpr.br` | `GRR20231045` | **Aluno principal da demo** (João Pedro Almeida). Senha já alterada + cadastro TADS (120 h) + `certificate.view_own` + `internship.view_own` + `tcc.view_own` + `communication.read` + `formative.submit` + `service_record.view_own`. Estágio (TCE enviado, relatório final pendente), TCC SUBMETIDO, formativas APROVADA (com certificado) / PENDENTE_CONFIRMACAO / INDEFERIDA, declarações EM_ANALISE e INDEFERIDA, atendimento PENDENTE_CIENCIA. Hub em `/comunicacao`. Nova atividade em `/formativas/nova`. Meus atendimentos em `/meus-atendimentos` |
| `rafael.martins@ufpr.br` | `GRR20242001` | Primeiro acesso (`senhaAlterada=false`); também tem cadastro acadêmico. Tem `internship.view_own` e `tcc.view_own` e listas vazias |
| `marina.costa@ufpr.br` | — (login só por e-mail) | Hospedeiro (`event.manage`, `event.host`), deliberante (`request.deliberate`), orientador do estágio (`internship.review`) e da banca do TCC (`tcc.review`). **Coordenadora do TADS** (não é membro da COE; o pool é do `sergio.tavares`) com `course.config` e **sem** `course.manage` — configura F6.1 e não vê o CRUD `/secretaria/cursos`. `communication.publish_class` publica em `/comunicacao/publicar` (turma ADS 2026/2 e curso TADS). Sem `formative.*` — `GET /formativas?canReview=true` é 403. Sem `internship.view_own` / `tcc.view_own` — `GET /estagios?aluno=me` e `GET /tccs?aluno=me` são 403 |
| `helena.prado@ufpr.br` | — (login só por e-mail) | Revisor CAAF (`formative.review`). Sem `event.manage` / `request.deliberate` |
| `marcos.oliveira@ufpr.br` | — (login só por e-mail) | Segundo CAAF do seed (`CatalogoPapeis.caaf`, o mesmo conjunto de `helena.prado`). Senha igual às outras (`TroqueEstaSenha1!`). Sem `event.manage` / `request.deliberate` |
| `patricia.souza@ufpr.br` | — (login só por e-mail) | CRUD TADS (`course.manage`, `subject.manage`, `user.manage_students`, `calendar.manage`) + `internship.manage` + `tcc.manage` + `diploma.register` + `report.view_secretary` + `dashboard.view_secretary` + `request.view_curso` + `request.triage` + `request.deliberate` + `service_record.create` + `alumni.list` + `event.manage` / `event.host` / `event.view_curso` + `request.internal_open` + `image_authorization.review` + `import.run` + `export.run`. Sem `course.config` / `formative.review` / `internship.view_own` / `internship.review` / `user.manage_all` / `report.view_coordinator` / `audit.read` / `system.observe` / `iam.manage_roles` / `iam.manage_authorities` / `request_type.manage` / `communication.manage_templates`. Não recebe deep-link. Nav **sem** o item “Solicitações” do aluno (só Deliberar), **sem** Configurar curso / Usuários / Auditoria / Jobs / Perfis / Autoridades / Tipos de solicitação / Templates / Relatórios da coordenação / Eventos (prof.) e **com** Cadastro de estágios, TCCs, Diplomas, Egressos, Atendimentos, Eventos (`/secretaria/eventos`), Estatísticas, Fila central, Atrasados, Nova interna, Autorizações de imagem, Importações, Exportações e Suporte. Sem o item Estágios/TCCs do aluno, a fila de revisão e o pool COE |
| `mariana.duarte@ufpr.br` | `GRR20191234` | Portal egresso (`alumni.view_own`); diploma PENDENTE |
| `ricardo.teixeira@ufpr.br` | `GRR20181876` | Segundo egresso; diploma ENTREGUE |
| `carlos.mendes@ufpr.br` | — | Professor e coordenador do curso Gestão da Informação (`GI-SEPT`); `course.config` só no GI (403 no TADS) |
| `sergio.tavares@ufpr.br` | — | Membro COE do TADS (`internship.review`): pool de estágios sem orientador |
| `beatriz.nogueira@ufpr.br` | `GRR20231112` | Colega: TCC APROVADO com nota, formativa AGUARDANDO_CAAF (pool CAAF) |
| `lucas.ferreira@ufpr.br` | `GRR20231207` | Estágio sem orientador no pool COE; declaração EM_ANALISE com prazo vencido |
| `camila.rocha@ufpr.br`, `isabela.lima@ufpr.br` | `GRR20232034`, `GRR20232258` | Alunos TADS MATRICULADO (autorização de imagem ABERTA, declaração EM_ANALISE / EM_AJUSTE) |
| `pedro.gomes@ufpr.br` | `GRR20221876` | Aluno TADS TRANCADO |
| `fernanda.ribeiro@ufpr.br` | `GRR20221340` | Aluna TADS FORMANDO; declaração DELIBERADA com protocolo `PROT-2026-90008` (verificação pública) |
| `ana.ferraz@ufpr.br`, `thiago.barbosa@ufpr.br` | `GRR20241501`, `GRR20241588` | Alunos do curso Gestão da Informação (`GI-SEPT`), MATRICULADO |
| `andre.vieira@ufpr.br` | — (login só por e-mail) | F7.1/F7.8 (`user.manage_all`, `user.reset_password`) + F7.7 (`audit.read`) + F7.6 (`system.observe`) + F7.2/F7.3 (`iam.manage_roles`, `iam.manage_authorities`) + F7.4 (`request_type.manage`) + F7.5 (`communication.manage_templates`). Nav **com** Usuários, Auditoria, Jobs (`/admin/jobs`), Perfis, Autoridades, Tipos de solicitação, Templates e Suporte. Sem caps de secretaria/aluno |

O seed IAM (`@Profile("dev")`, `iam.seed.enabled`) **substitui** o conjunto de authorities (revoga extras) e registra no log. O seed acadêmico respeita o mesmo flag e **não** apaga secretários extras de TADS (só adiciona `patricia.souza` se ausente). O PUT de curso **não** é `replaceAll` da lista enviada: re-adiciona o `usuarioId` de quem edita (anti-lockout). Coordenador e secretários saem do picker (`GET /iam/usuarios`); id inexistente → 422.

Eventos seed (anfitriã `marina.costa`): `"Oficina de Docker para Aplicações Web"` (EM_ANDAMENTO, `SECRET_SINGLE`, janela aberta a cada subida), `"Workshop de Testes Automatizados com JUnit e Kotest"` (AGENDADO), `"Palestra: Carreira em Tecnologia e Ciência de Dados"` (AGENDADO, `QR_SINGLE`) e três CONCLUIDO com presença de `joao.almeida`. O PIN `123456` (`EVENT_DEV_PIN`) vale para os eventos `SECRET_SINGLE` e some se a API reiniciar (store em memória). Para repetir o circuito, crie um evento novo em `/professor/eventos` — PIN ou token QR aparece **somente** na host-session.

---

## Smoke (um usuário por papel)

1. **Aluno** — `joao.almeida@ufpr.br` / `GRR20231045` → `/inicio`: saudação, período ou alerta, solicitações, eventos. Horas `N / 120` após CAAF (sem aprovação → `0 / 120`). `/certificados` baixa se `_links.download`. `/eventos` → presença (oficina seed = `SECRET_SINGLE`). Nav **com** Comunicação (`communication.read`).
2. **Primeiro acesso** — `rafael.martins@ufpr.br` → `/primeiro-acesso`. O resto do sistema responde 403 no gate.
3. **Professor** — `marina.costa@ufpr.br` → `/inicio` carrega o BFF do professor (`GET /bff/dashboard/professor`, cap `dashboard.view_self_professor`). Sem “Olá, aluno” e sem Cursos da secretaria. Nav **com** Configurar curso, Comunicação, Publicar comunicado, **Revisão de estágios** (`/estagios?to=me`, porque é orientadora) e **Revisão de TCCs** (`/tccs?to=me`). O item Atribuição de estágios continua no menu por `internship.review`, mas o pool vem vazio: ela não é membro da COE, e sem os itens Estágios/TCCs do aluno. `/professor/eventos` hospeda os 4 modos. Encerrar → `CONCLUIDO` sem PDF. `GET /formativas?canReview=true` → 403. Fila `/solicitacoes?to=me` **sem** filtro `view_curso`.
4. **Anônimo** — `/login`, `/contato`, protocolo 200. `/bff`, `/events` e **`/academico/**`** → 401. Número `PROT-…` sai de `/solicitacoes/nova`.
5. **Aluno sem cap acadêmica** — `GET /academico/cursos` → 403. Nav **sem** Cursos / Eventos prof. / Revisão CAAF. Nav **com** Estágios e TCCs e **sem** as filas de revisão. `GET /events?mine=true` e host-session → 403.
6. **Secretaria** — `patricia.souza@ufpr.br` → CRUD TADS 200/201; curso de outro secretário → 404. Nav **sem** Revisão CAAF / Eventos prof. / item Solicitações do aluno (só Deliberar) / Configurar curso e **com** Cadastro de estágios. `GET /coordenacao/cursos/{id}/config` → 403. Fila `view_curso` não lista aluno de outro curso.
7. **Formativas** — presença **COMPLETA** → `PENDENTE_CONFIRMACAO` → aluno confirma → `AGUARDANDO_CAAF`. Em DUAL não nasce na entrada. F5 em `/formativas` recarrega a SPA, não a API.
8. **Deliberação** — aluno abre `DECLARACAO_SIMPLES`. Mailpit (`:8025`) e-mail ao professor com `?token=`. Sem sessão: banner + login. Deferir consome o JTI. Secretaria não recebe deep-link. Sem `request.deliberate` → 403 na transição.
9. **Recuperar senha** — `/recuperar-senha` com e-mail válido ou inexistente: mesmo 202. Só o cadastrado chega no Mailpit (`/nova-senha?token=`).
10. **CAAF** — `helena.prado@ufpr.br` nav **sem** Eventos prof. / Cursos / Estágios. Aprova em `/formativas?to=me` → certificado na mesma TX. Aluno: horas `N / 120` e KPI ≥ 1. F0.7 verifica o hash. Sem `formative.review` / `certificate.view_own` → 403.
11. **Estágio** — `joao.almeida` em `/estagios` vê o seed (sem “Novo estágio”), abre o detalhe e envia o PDF se `_links.upload`. `marina.costa` em `/estagios?to=me` emite parecer no documento e arquiva quando todos os obrigatórios estão `APROVADO`. Sem lote de parecer. Anônimo → 401. Outro aluno no id → 404. `patricia.souza` registra em `/secretaria/estagios` (menu Cadastro de estágios, `internship.manage`) um estágio com orientador vazio; `joao.almeida` e `marina.costa` não veem esse item e tomam 403 no `POST /estagios`.
12. **TCC** — `joao.almeida` em `/tccs` vê o seed (sem “Novo TCC”), abre o detalhe e envia o PDF se `_links.upload-final`. `marina.costa` em `/tccs?to=me` só vê o TCC depois do envio e registra nota + parecer um a um. Sem lote e sem certificado. Anônimo → 401. Outro aluno no id → 404. `patricia.souza` registra em `/secretaria/tccs` (menu Cadastro de TCCs, `tcc.manage`) com banca pelo picker; `joao.almeida` e `marina.costa` não veem esse item e tomam 403 no `POST /tccs`.
13. **F6.1** — `marina.costa` abre Configurar curso (TADS), altera horas 120→150 e salva. UUID de outro curso → 403. `patricia.souza` não vê a tela. Quem já era elegível pelo limiar 120 permanece.
14. **Pool COE** — `sergio.tavares` em `/comissoes/coe` vê o seed sem orientador, **Atribuir a mim**, e o item passa a `/estagios?to=me`. Sem botão “Aprovar selecionados”. `marina.costa` não é membro: a tela abre por `internship.review` e o pool vem vazio. Sem `internship.review` → 403. Secretaria/aluno não veem o item.
15. **MinIO** — PDF de certificado, estágio ou TCC grava `storage_key` e o download sai por URL pré-assinada (15 min). Console `:9001`, bucket `so2`. Certificado oficial continua só o gerado pelo sistema.
16. **Diploma** — `patricia.souza` em `/secretaria/diplomas` (menu Diplomas, `diploma.register`) vê elegíveis do TADS e confirma a colação. Curso de outro secretário: `403` em `/diplomas/elegiveis`, `GET /diplomas` e `POST /diplomas`; diploma por id: `404`. Sem curso vinculado: `403`. Segunda colação do mesmo aluno: `409`. O egresso vê o diploma em `/egressos/me`; `alumni.view_own` não muda.
17. **F6.2** — `marina.costa` abre `/coordenacao/relatorios` (`report.view_coordinator`). Sigla de outro curso → 403. `patricia.souza` não vê o item.
18. **Expo P2** — `joao.almeida` no app vê formativas, estágio, TCC e certificados pelo menu `_links`. `mariana.duarte` cai em `/egresso/inicio`. Sem deliberação, CAAF, F5, FCM ou Expo web.
19. **F5.18** — `patricia.souza` abre `/secretaria/estatisticas` (`report.view_secretary`). Curso fora do escopo → 403. `marina.costa` não vê o item.
20. **Fila central** — `patricia.souza` em `/solicitacoes` vê a fila dos cursos dela (`request.view_curso`), com `slaStatus`. `/secretaria/atrasados` lista `?slaBreached=true`. O CSV (`?format=csv`) exporta esse filtro a partir da página 0 com `size` 100. Se o total passa de 100, a tela avisa: “O CSV traz só os 100 primeiros do filtro.” `PATCH /requests/bulk` atribui deliberador quando o `_links` existe. Aluno de outro curso não aparece. Quem não tem `request.view_curso` não ganha o filtro.
21. **Dashboard da secretaria** — `patricia.souza` em `/inicio` (`dashboard.view_secretary`, rel `painel`) vê KPIs, fila prioritária, banner de SLA e agenda do dia só dos cursos dela. Curso de outro secretário não entra na conta. Sem curso vinculado → 403. Aluno e professor não recebem esse payload (o `painel` deles aponta o BFF próprio; `GET /bff/dashboard/secretary` → 403). Atalhos só com `_links`; Importações e Exportações aparecem porque o seed tem as caps. Atualizar recarrega com skeleton.
22. **Perfil** — `joao.almeida` abre Perfil, Segurança e Notificações (`user.update_own_profile`). Em `/perfil`, telefone sujo habilita Salvar; Cancelar não chama a API; GRR e e-mail institucional não mudam. Em `/perfil/seguranca`, senha atual errada fica em 401 e a sessão continua; senha nova encerra os outros aparelhos. Encerrar só aparece com `_links.encerrar`. Em `/perfil/notificacoes`, CRITICAL fica bloqueado; o restante grava canal, DND e digest. Sem push e sem job de digest.
23. **Comunicação** — `joao.almeida` em `/comunicacao` vê a turma e o inbox (CTA só com `_links.acao`). Filtro vazio mostra “Nenhuma comunicação encontrada.” Marcar lido só dispara se `_links.marcar-lido` existir. `marina.costa` em `/comunicacao/publicar` escolhe turma ou curso (sem “todos os alunos da universidade”), publica com título e corpo e o Mailpit recebe o e-mail. Quem não tem a capability toma 403. Audiência de outro curso toma 422. Outro aluno não marca lido o aviso alheio.
24. **Formativa manual** — `joao.almeida` em `/formativas` vê “Nova atividade” (`formative.submit`, `_links.nova`). Em `/formativas/nova` escolhe um tipo do TADS, informa as horas e anexa PDF, JPEG ou PNG. A entrada nasce `AGUARDANDO_CAAF` / `COMPROVANTE` e aparece na fila de `helena.prado`. “Aprovar selecionados” no pool não cobre esse item. Sem o link, o botão não existe. Tipo de outro curso ou arquivo inválido → 422.
25. **Atendimentos** — `patricia.souza` em `/secretaria/atendimentos` registra aluno + categoria + assunto + resposta (PDF opcional ≤ 10 MB). O preview não chama HTTP. `joao.almeida` em `/meus-atendimentos` dá ciência só com `_links.acknowledge`. Filtro pendente vazio: “Nenhum atendimento pendente.” Segunda ciência → 409. Outro aluno → 404. Sem cap → 403.
26. **Egressos** — `patricia.souza` em `/secretaria/egressos` (`alumni.list`) lista nome/curso/ano/situação em páginas de 20 (Anterior/Próxima; “Página N de M” quando há mais de uma). O CSV (`?format=csv`) usa o filtro atual (curso, ano, situação), página 0 e `size` 100. Se o total passa de 100, a tela avisa que o arquivo traz só os 100 primeiros. Fora da última página, avisa “Há mais nesta lista.” Sem “Novo egresso”. Curso fora do escopo → 403. `mariana.duarte` não vê a tela. Colação continua em `/secretaria/diplomas`.
27. **Eventos da secretaria** — `patricia.souza` em `/secretaria/eventos` cria no mesmo `POST /events` com curso do escopo e opera em `/secretaria/eventos/:id/operacao`. Nav **sem** Eventos (prof.). `CONCLUIDO` sem Editar/Excluir. DELETE com presença → 422. DELETE de `CONCLUIDO` → 409. Encerrar continua sem PDF.
28. **Solicitação interna e imagem** — `patricia.souza` em `/solicitacoes/nova` vê “Em nome de” (`nova-interna`) e abre a solicitação em nome do aluno do TADS. `joao.almeida` não vê o combobox. Aluno de outro curso → 403. Em `/secretaria/autorizacoes-imagem`, aprovar/rejeitar só com `_links`. Um item fora de `ABERTA` no `PATCH /requests/bulk-deliberate` → 409 e o lote inteiro permanece como estava.
29. **Importações e exportações** — `patricia.souza` em `/secretaria/importacoes` baixa o modelo, envia a planilha e só confirma com zero erros. Arquivo acima de 20 MB não é enviado. Em `/secretaria/exportacoes`, Gerar devolve o job (202, status processando); Baixar só aparece com `_links.download`. Sem cap → 403.
30. **Audit-log** — `andre.vieira` em `/admin/audit-log` (`audit.read`) filtra ator, ação e período. O diff abre na própria linha, sem segundo GET. Não há Excluir nem Editar. `patricia.souza` não vê o item. `GET /audit-log` sem a cap → 403. `DELETE /audit-log` → 405.
31. **Jobs** — `andre.vieira` em `/admin/jobs` (`system.observe`). Reentregar só com `_links.retry` (FAILED ou DEAD). `POST /admin/outbox/{id}/reentrega` de SENT → 409; de FAILED volta a PENDING e zera tentativas. Sem a cap → 403. `patricia.souza` e `joao.almeida` não veem o item.
32. **Perfis e autoridades** — `andre.vieira` em `/admin/perfis` e `/admin/autoridades`. Perfil de sistema não tem Excluir. Excluir perfil com usuário ativo → 422 `role-in-use` e a linha permanece. “Gerenciar perfis” na F7.1 só com `_links.gerenciar-perfis`. `patricia.souza` não vê os itens.
33. **Tipos de solicitação** — `andre.vieira` em `/admin/tipos-solicitacao` (`request_type.manage`). JSON inválido desabilita Publicar e a API responde 422 sem avançar a versão. DRAFT não aparece em `/solicitacoes/nova`. Publicar não altera o snapshot de solicitação já aberta. `patricia.souza` não vê o item.
34. **Templates** — `andre.vieira` em `/admin/templates-comunicacao` (`communication.manage_templates`). Preview troca `{{nome}}` e `{{protocolo}}` sem novo GET. `{{aluno_email}}` fica em danger. Revisão antiga deixa Salvar desabilitado. Nome duplicado → 409. `patricia.souza` e `joao.almeida` não veem o item.
35. **Busca** — em qualquer tela autenticada, `Ctrl+K` abre a paleta. Um caractere não chama `GET /search`. Aluno não vê o grupo Usuários nem solicitação de outro. Sem `user.manage_all` a lista de usuários vem vazia.
36. **Suporte** — qualquer sessão abre `/suporte` (rel `suporte`). O primeiro item do FAQ começa aberto e não há Excluir. Assunto vazio não envia. Ticket válido nasce `SUPORTE_TECNICO` com protocolo `PROT-…` e o formulário permanece. O 4º na mesma hora responde 429.

F0.7 não aceita upload de PDF (CA-04). Encerrar evento continua sem PDF. Egresso não acessa `/formativas` nem `/certificados`.
