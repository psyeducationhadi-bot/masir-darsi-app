#!/usr/bin/env python3
"""Create a standards-compliant JAR/APK v1 signature without Android build tools."""

from __future__ import annotations

import base64
import hashlib
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path


def digest(data: bytes) -> str:
    return base64.b64encode(hashlib.sha256(data).digest()).decode("ascii")


def header(name: str, value: str) -> bytes:
    raw = f"{name}: {value}".encode("utf-8")
    lines: list[bytes] = []
    first = True
    while raw:
        limit = 72 if first else 71
        chunk = raw[:limit]
        raw = raw[limit:]
        lines.append((b"" if first else b" ") + chunk)
        first = False
    return b"\r\n".join(lines) + b"\r\n"


def sign(apk: Path, cert: Path, key: Path) -> None:
    with zipfile.ZipFile(apk, "r") as archive:
        entries = [
            info
            for info in archive.infolist()
            if not info.is_dir()
            and not info.filename.upper().startswith("META-INF/CERT.")
            and info.filename.upper() != "META-INF/MANIFEST.MF"
            and not info.filename.upper().endswith(".SF")
        ]
        payloads = [(info.filename, archive.read(info.filename)) for info in entries]

    manifest_main = header("Manifest-Version", "1.0") + header("Created-By", "Masir Balini Builder") + b"\r\n"
    sections: list[tuple[str, bytes]] = []
    for name, data in payloads:
        section = header("Name", name) + header("SHA-256-Digest", digest(data)) + b"\r\n"
        sections.append((name, section))
    manifest = manifest_main + b"".join(section for _, section in sections)

    sf = (
        header("Signature-Version", "1.0")
        + header("Created-By", "Masir Balini Builder")
        + header("SHA-256-Digest-Manifest", digest(manifest))
        + b"\r\n"
    )
    for name, section in sections:
        sf += header("Name", name) + header("SHA-256-Digest", digest(section)) + b"\r\n"

    with tempfile.TemporaryDirectory(prefix="masir-sign-") as temp_dir:
        temp = Path(temp_dir)
        sf_path = temp / "CERT.SF"
        rsa_path = temp / "CERT.RSA"
        sf_path.write_bytes(sf)
        subprocess.run(
            [
                "openssl", "cms", "-sign", "-binary", "-in", str(sf_path),
                "-signer", str(cert), "-inkey", str(key), "-outform", "DER",
                "-out", str(rsa_path), "-md", "sha256", "-nosmimecap",
            ],
            check=True,
        )
        rsa = rsa_path.read_bytes()

    with zipfile.ZipFile(apk, "a", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        archive.writestr("META-INF/MANIFEST.MF", manifest)
        archive.writestr("META-INF/CERT.SF", sf)
        archive.writestr("META-INF/CERT.RSA", rsa)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("usage: sign_apk_v1.py APP.apk CERT.pem KEY.pem")
    sign(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
