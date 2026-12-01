import json
import os
import sys
import urllib.request
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

import acme.challenges
import acme.client
import acme.crypto_util
import acme.messages
import josepy as jose

DIRECTORY_URL = os.environ.get("LENEP_ACME_DIRECTORY", "https://acme-v02.api.letsencrypt.org/directory")
DOMAIN = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("LENEP_CERT_DOMAIN", "lenep.svg-2m.com")
EMAIL = os.environ.get("LENEP_ACME_EMAIL", "admin@svg-2m.com")
CERT_DIR = os.environ.get("LENEP_CERT_DIR", r"C:\Users\Administrator\Desktop\cert")
ACME_ENDPOINT = os.environ.get("LENEP_ACME_CHALLENGE_URL", "http://127.0.0.1:9000/api/acme-challenge")


def issue_certificate() -> None:
    account_key = jose.JWKRSA(key=rsa.generate_private_key(public_exponent=65537, key_size=2048))
    net = acme.client.ClientNetwork(account_key, user_agent="lenep-ssl-issuer/1.0")
    directory = acme.messages.Directory.from_json(net.get(DIRECTORY_URL).json())
    client = acme.client.ClientV2(directory, net)

    client.new_account(acme.messages.NewRegistration.from_data(email=EMAIL, terms_of_service_agreed=True))

    cert_pkey = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    csr_pem = acme.crypto_util.make_csr(
        cert_pkey.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        ),
        [DOMAIN],
    )

    order = client.new_order(csr_pem)
    for authz in order.authorizations:
        for chal in authz.body.challenges:
            if isinstance(chal.chall, acme.challenges.HTTP01):
                response, validation = chal.response_and_validation(account_key)
                token = chal.chall.encode("token")
                req = urllib.request.Request(
                    ACME_ENDPOINT,
                    data=json.dumps({"token": token, "content": validation}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=10) as r:
                    if r.status >= 400:
                        raise RuntimeError(f"ACME challenge endpoint returned HTTP {r.status}")

                client.answer_challenge(chal, response)
                final_order = client.poll_and_finalize(order)

                os.makedirs(CERT_DIR, exist_ok=True)
                cert_path = os.path.join(CERT_DIR, f"{DOMAIN}-crt.pem")
                key_path = os.path.join(CERT_DIR, f"{DOMAIN}-key.pem")

                with open(cert_path, "w", encoding="utf-8") as f:
                    f.write(final_order.fullchain_pem)
                with open(key_path, "wb") as f:
                    f.write(
                        cert_pkey.private_bytes(
                            encoding=serialization.Encoding.PEM,
                            format=serialization.PrivateFormat.TraditionalOpenSSL,
                            encryption_algorithm=serialization.NoEncryption(),
                        )
                    )
                print(f"Issued certificate for {DOMAIN}: {cert_path}")
                return

    raise RuntimeError("No HTTP-01 challenge found in ACME order.")


if __name__ == "__main__":
    issue_certificate()
