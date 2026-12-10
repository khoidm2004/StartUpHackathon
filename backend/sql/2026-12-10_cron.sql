select cron.schedule('geo-daily', '0 3 * * *', $$
  select net.http_post(url := '<BACKEND_URL>/api/local/daily',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);