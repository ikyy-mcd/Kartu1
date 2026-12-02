# Kartu1

Kartu interaktif "Can We Talk for a Moment?" yang mengirim jawaban melalui Supabase Edge Function ke MailerSend.

## Konfigurasi Supabase

Atur secrets berikut pada project Supabase:

```bash
supabase secrets set \
  ALLOWED_ORIGIN="http://localhost:5500,https://ikyy-mcd.github.io" \
  MAILERSEND_API_KEY="<API key MailerSend>" \
  MAILERSEND_FROM_EMAIL="<alamat pengirim yang sudah diverifikasi>" \
  MAILERSEND_FROM_NAME="Can We Talk" \
  MAILERSEND_RECIPIENT_EMAIL="mr.x.198773@gmail.com"
```

Kemudian deploy function:

```bash
supabase functions deploy send-response-email --project-ref seqibqkeartzdlndenwk
```
