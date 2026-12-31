#!/bin/sh

set -eu

DOWNLOADS=https://github.com/umpordez/pitjob/releases/latest/download

refuse() {
    echo "There is no pitjob for $1. What there is: https://github.com/umpordez/pitjob/releases/latest" >&2
    exit 1
}

system_name() {
    case "$(uname -s)" in
        Darwin) echo macos ;;
        Linux) echo linux ;;
        *) refuse "$(uname -s)" ;;
    esac
}

chip_name() {
    case "$(uname -m)" in
        arm64 | aarch64) echo arm64 ;;
        x86_64 | amd64) echo x64 ;;
        *) refuse "$(uname -m)" ;;
    esac
}

main() {
    system="$(system_name)"
    chip="$(chip_name)"
    file="pitjob-$system-$chip.tar.gz"
    folder="$(mktemp -d)"
    trap 'rm -rf "$folder"' EXIT
    echo "Getting $file"
    curl -fL --progress-bar "$DOWNLOADS/$file" -o "$folder/$file"
    tar xzf "$folder/$file"
    echo "Ready: ./pitjob"
}

main
