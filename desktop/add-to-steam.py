# /// script
# requires-python = ">=3.12"
# dependencies = ["vdf==3.4"]
# ///
"""Adds the installed game to the Steam library of whoever Steam signs in as here: uv run desktop/add-to-steam.py
Steam has to be closed, because it writes its list of games back when it exits. Running this again updates the entry."""
import binascii, shutil, sys
from pathlib import Path
import vdf

NAME = "Bing Bing Wahoo"
HOME = Path.home(); STEAM = HOME / ".local/share/Steam"; GAME = HOME / ".local/opt/bing-bing-wahoo"; ART = Path(__file__).resolve().parents[1] / "shots/steam"
EXE = f'"{GAME / "bing-bing-wahoo"}"'
APPID = binascii.crc32((EXE + NAME).encode()) | 0x80000000

pid = (HOME / ".steam/steam.pid").read_text().strip()
if Path(f"/proc/{pid}/comm").exists() and Path(f"/proc/{pid}/comm").read_text().startswith("steam"): sys.exit("Steam is running; close it first")
registry = vdf.loads((HOME / ".steam/registry.vdf").read_text()); login = registry["Registry"]["HKCU"]["Software"]["Valve"]["Steam"]["AutoLoginUser"]
account = [int(k) - 76561197960265728 for k, v in vdf.loads((STEAM / "config/loginusers.vdf").read_text())["users"].items() if v["AccountName"] == login]
if len(account) != 1: raise ValueError(f"{login} is not one of this Steam's accounts")
config = STEAM / f"userdata/{account[0]}/config"; file = config / "shortcuts.vdf"
entries = list(vdf.binary_loads(file.read_bytes())["shortcuts"].values()) if file.exists() else []  # there is no file until the first such game is added
if file.exists(): shutil.copy2(file, config / "shortcuts.vdf.before-bing-bing-wahoo")
mine = {"appid": APPID - 2 ** 32, "AppName": NAME, "Exe": EXE, "StartDir": f'"{GAME}/"', "icon": str(GAME / "icon.png"), "ShortcutPath": "", "LaunchOptions": "", "IsHidden": 0, "AllowDesktopConfig": 0, "AllowOverlay": 0, "OpenVR": 0, "Devkit": 0, "DevkitGameID": "", "DevkitOverrideAppID": 0, "LastPlayTime": 0, "FlatpakAppID": "", "tags": {}}
old = [e for e in entries if e["AppName"] == NAME]
if old: mine["LastPlayTime"] = old[0]["LastPlayTime"]
entries = [e for e in entries if e["AppName"] != NAME] + [mine]
file.write_bytes(vdf.binary_dumps({"shortcuts": {str(i): e for i, e in enumerate(entries)}}))
grid = config / "grid"; grid.mkdir(exist_ok=True)
for art, name in (("cover.png", f"{APPID}p.png"), ("wide.png", f"{APPID}.png"), ("hero.png", f"{APPID}_hero.png"), ("logo.png", f"{APPID}_logo.png")): shutil.copy2(ART / art, grid / name)
print(f"{NAME} is in {login}'s library: app {APPID}, {len(entries)} non-Steam game(s) in the list; start it with steam://rungameid/{APPID << 32 | 0x02000000}")
