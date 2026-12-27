# Custom RCTF setup

* HTTPS
* Some config already done

## How to run

1. Clone repo
2. Change values in `.env` that need to be changed

`RCTF_TOKEN_KEY` can be generated with `openssl rand -base64 32`

## Setting up server

Choose latest ubuntu.

```bash
sudo apt install docker-compose
sudo usermod -aG docker
exit
```

Then log in again.

```bash
docker compose up -d
```
