select cron.schedule('geo-daily', '0 3 * * *', $$
  select net.http_post(url := '<BACKEND_URL>/api/local/daily',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);
select cron.schedule('geo-run-pending', '*/10 3-5 * * *', $$
  select net.http_post(url := '<BACKEND_URL>/api/local/generator/run-pending',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);