# Métricas agregadas de uso

A tabela `usage_daily` preserva somente uma data UTC e totais numéricos, sem vínculo permanente com salas ou participantes. Não é um log de eventos. As métricas continuam disponíveis após a exclusão dos dados operacionais da sala.

## O que é coletado

| Campo | Significado |
| --- | --- |
| `day` | Dia UTC do evento ou do intervalo contabilizado. |
| `rooms_created` | Salas criadas com sucesso nesse dia. |
| `rooms_closed` | Salas encerradas ou expiradas nesse dia. |
| `closed_room_duration_ms` | Soma da duração das salas encerradas, atribuída ao dia do encerramento. |
| `participants_joined` | Primeiras conexões aceitas por participante dentro de uma sala, incluindo o anfitrião. |
| `peak_room_participants` | Maior quantidade simultânea observada em uma única sala naquele dia. |
| `messages_sent` | Mensagens novas aceitas; reenvios deduplicados e mensagens recusadas não contam. |
| `screen_share_ms` | Soma dos intervalos finalizados de compartilhamento confirmado pelo cliente, divididos pelos dias UTC atravessados. |

Uma mesma pessoa entrando em salas diferentes conta em cada sala; não há identificação de pessoas únicas, fingerprint ou rastreamento entre sessões. Reservar uma participação pelo convite sem conectar à sala não conta como presença. Reconectar ou substituir o socket da mesma participação não incrementa o total. Entrar novamente com uma nova credencial conta como outra participação.

O pico é por sala, não a soma de usuários simultâneos da plataforma. É atualizado nas entradas e pela manutenção das conexões. Um dia sem amostras não deve ser interpretado como disponibilidade zero do serviço.

## Duração e dados derivados

Não são persistidas médias, percentuais ou cópias de relatórios. A view `usage_daily_report` calcula a duração média dividindo `closed_room_duration_ms` por `rooms_closed`, e converte os tempos para segundos. Para calcular a média de um mês, divida a soma dos tempos pela soma das salas encerradas, em vez de tirar a média das médias diárias.

A duração da sala vai da criação ao encerramento lógico, incluindo espera e tolerância de reconexão; não representa minutos de vídeo assistido. Ao expirar, o fim é limitado à validade do anfitrião ou a 24 horas desde a criação. Um cron atrasado não prolonga a duração contabilizada. Salas ainda abertas não entram na duração média.

O compartilhamento começa quando o cliente confirma uma track de vídeo ativa, após a autorização. Conceder permissão sozinho não inicia a contagem. O servidor valida o apresentador e usa seu relógio. Status duplicados não reiniciam o intervalo; parada, troca de apresentador, desconexão e encerramento finalizam o intervalo correspondente.

A confirmação usa uma concessão renovada de 45 segundos. Uma falha abrupta pode introduzir imprecisão de até esse período: esta é uma métrica de uso estimada, não uma medição de frames recebidos pelo convidado. Intervalos em andamento são consolidados quando terminam ou quando a manutenção detecta expiração. Capturas simultâneas em salas diferentes somam seus tempos.

## Privacidade e persistência

O histórico de métricas **não contém** texto de mensagens, nomes, títulos de salas, IDs de sala/participante/socket, tokens, convites, IPs, URLs de conteúdo, SDP, áudio, vídeo ou imagens.

Enquanto a sala existe, os horários de captura e a marca de primeira conexão ficam em suas próprias linhas operacionais. Esses marcadores são apagados junto da sala; não criam um histórico identificável de sessões. O chat operacional continua limitado às últimas 100 mensagens da sala e é apagado ao encerrá-la. Seu conteúdo não é copiado para a análise.

O banco reiniciado começa a coleta com a migração inicial do Prisma. Não existe histórico recuperado do banco anterior. O histórico agregado é mantido até remoção administrativa; não existe endpoint público de consulta ou coleta arbitrária de eventos.

## Consultar e exportar

Depois de aplicar `npm run db:migrate`, com `DATABASE_URL` configurada:

```sh
node --env-file-if-exists=.env --import tsx scripts/usage-report.ts --days 30
```

Para CSV:

```sh
mkdir -p work
node --env-file-if-exists=.env --import tsx scripts/usage-report.ts --days 90 --format csv > work/usage.csv
```

O período inclui o dia UTC atual e os dias anteriores, sem preencher datas ausentes. O padrão é 30 dias; o intervalo permitido vai de 1 a 3660. O script usa Prisma para consultar os agregados e calcular o relatório, e exige acesso ao banco. Inteiros grandes e decimais podem aparecer como strings em JSON para preservar a precisão do PostgreSQL.

Também é possível consultar pelo console SQL do provedor:

```sql
SELECT * FROM usage_daily_report ORDER BY day DESC;
```

Resumo mensal:

```sql
SELECT date_trunc('month', day::timestamp)::date AS month,
       sum(rooms_created) AS rooms_created,
       sum(rooms_closed) AS rooms_closed,
       sum(participants_joined) AS participants_joined,
       max(peak_room_participants) AS peak_room_participants,
       sum(messages_sent) AS messages_sent,
       round(sum(closed_room_duration_ms) / 1000.0
             / nullif(sum(rooms_closed), 0), 2) AS average_room_seconds,
       round(sum(screen_share_ms) / 1000.0, 2) AS screen_share_seconds
FROM usage_daily
GROUP BY 1
ORDER BY 1 DESC;
```

## Consistência e testes

Triggers contam criação e inserções de mensagens dentro da transação original. O trigger de exclusão consolida o encerramento antes do cascade, uma única vez. Primeira presença e marcadores de captura usam o lock da sala, compartilhado entre instâncias. Rollbacks não deixam contadores parciais. A limpeza exclui uma sala por transação para evitar reter locks de várias salas enquanto atualiza os totais diários.

`npm run test:integration` executa `tests/integration/analytics.test.ts`, cobrindo dois backends, reconexão, deduplicação, exclusão, fechamento concorrente, atraso do cron, buckets UTC, rollback, ausência de conteúdo identificável nos agregados e relatórios JSON/CSV. Os arquivos da integração rodam em sequência porque verificam contadores compartilhados no mesmo banco descartável.

Qualidade recebida, bitrate, erros de mídia, quedas de rede e uso de navegadores/dispositivos não são coletados por essa implementação.
