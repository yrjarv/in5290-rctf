# Custom RCTF setup

* HTTPS
* Some config already done

## How to run

1. Clone repo
2. Change values in `.env` that need to be changed
3. Create SSH key pair, save private key as `gitops_key`

`RCTF_TOKEN_KEY` can be generated with `openssl rand -base64 32`

After registering the admin users, run `docker exec -it in5290-rctf-rctf-1 sh`
and run `rctf user promote <admin email>` for each admin email.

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
