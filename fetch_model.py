"""Optional one-time fetch. Only public model files; no inference or health data here."""
import concurrent.futures as futures
import hashlib
import os
from pathlib import Path
import shutil
import time
import urllib.request
import sys

REV = '89644892e4d85e24eaac8bacfd4f463576704203'
SHA = '7de1838c87a5349b016c26a1c3f7d2bc400a3d485f95ef39a7059ffd734977a0'
SIZE = 4255140312
DEST = (Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent / 'models') / 'Qwen3-VL-2B-Instruct'
BASE = f'https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct/resolve/{REV}/'
SMALL = 'chat_template.json config.json generation_config.json merges.txt preprocessor_config.json tokenizer.json tokenizer_config.json video_preprocessor_config.json vocab.json README.md'.split()
def fetch(name):
    target = DEST / name
    tmp = target.with_suffix(target.suffix + '.part')
    big = name == 'model.safetensors'
    if target.exists() and (not big or target.stat().st_size == SIZE):
        return
    for attempt in range(5):
        try:
            off = tmp.stat().st_size if big and tmp.exists() else 0
            url = BASE + name
            if big and attempt >= 2:
                url = 'https://www.modelscope.cn/models/Qwen/Qwen3-VL-2B-Instruct/resolve/master/' + name
            if not big or off != SIZE:
                request = urllib.request.Request(url,headers={'Range': 'bytes=%s-' % off} if off else {})
                with urllib.request.urlopen(request,timeout=90) as r:
                    append = off and r.status == 206 and r.headers['Content-Range'].startswith(f'bytes {off}-')
                    with tmp.open('ab' if append else 'wb') as w:
                        shutil.copyfileobj(r,w,1024*1024)
            if big:
                if tmp.stat().st_size != SIZE:
                    raise ValueError('File size mismatch')
                sha=hashlib.sha256()
                with tmp.open('rb') as src:
                    for chunk in iter(lambda:src.read(4<<20),b''): sha.update(chunk)
                if sha.hexdigest() != SHA:
                    tmp.unlink()
                    raise ValueError('SHA256 mismatch')
            os.replace(tmp,target)
            print(name,target.stat().st_size,flush=True)
            return
        except Exception as exc:
            print(name,attempt,type(exc).__name__,str(exc)[:90],flush=True)
            time.sleep(2+attempt)
    raise RuntimeError(name)
if __name__ == "__main__":
    DEST.mkdir(exist_ok=True,parents=True)
    with futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, ['model.safetensors']+SMALL))
    print('Model files ready.')

