#!/bin/zsh
cd "${0:A:h}/dist" || exit 1
address=$(ipconfig getifaddr "$(route -n get default | awk '/interface:/{print $2}')")
if [[ -z "$address" ]]; then
  echo "Connect your Mac to Wi-Fi and open this launcher again."
  exit 1
fi
echo "On the same Wi-Fi, open this address in iPad Safari"
echo "http://$address:8361/"
echo "Only the game folder is shared. Press Control-C to stop sharing."
python3 -m http.server 8361 --bind "$address"
