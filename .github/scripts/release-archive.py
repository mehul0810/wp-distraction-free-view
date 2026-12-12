"""Check version metadata and optionally archive the exact exported SVN tag."""
import argparse
import hashlib
import re
import stat
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def header(path, name):
    pattern = rf"^[ \t*]*{re.escape(name)}:[ \t]*(.+?)[ \t]*$"
    matches = re.findall(pattern, path.read_text(), re.MULTILINE | re.IGNORECASE)
    return matches[0] if len(matches) == 1 else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    parser.add_argument("directory", type=Path)
    parser.add_argument("archive", nargs="?", type=Path)
    args = parser.parse_args()
    slug = "wp-distraction-free-view"
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,2}", args.version):
        parser.error("expected a numeric stable release tag")
    for path, name in [(f"{slug}.php", "Version"), ("readme.txt", "Stable tag")]:
        if header(args.directory / path, name) != args.version:
            parser.error(f"{path} {name} does not match release {args.version}")
    constants = (args.directory / "config/constants.php").read_text()
    versions = re.findall(r"""^\s*define\(\s*['"]WPDFV_VERSION['"],\s*['"]([^'"]+)['"]\s*\);""",
                          constants, re.MULTILINE)
    if versions != [args.version]:
        parser.error(f"runtime WPDFV_VERSION does not match release {args.version}")
    if args.archive is None:
        return

    expected = {}
    with ZipFile(args.archive, "x") as archive:
        for path in sorted(args.directory.rglob("*")):
            if path.is_symlink():
                parser.error(f"unexpected symlink in the release: {path}")
            if not path.is_file():
                continue
            entry = ZipInfo(f"{slug}/{path.relative_to(args.directory).as_posix()}")
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o644) << 16
            data = path.read_bytes()
            expected[entry.filename] = hashlib.sha256(data).digest()
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
    with ZipFile(args.archive) as archive:
        actual = {name: hashlib.sha256(archive.read(name)).digest() for name in archive.namelist()}
    if expected != actual:
        parser.error("archive contents differ from the exported release tag")
    print(f"Verified {len(expected)} files for {slug} {args.version}")


if __name__ == "__main__":
    main()
