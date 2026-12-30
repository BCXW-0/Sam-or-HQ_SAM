"""Install optional language assets into an explicitly supplied ComfyUI models folder.
Download only from upstream. Existing destination directories are left untouched.
"""
import argparse
from pathlib import Path
import tempfile

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('models',type=Path)
    ap.add_argument('--translate',action='store_true',help='Also install the Helsinki-NLP translation model')
    args=ap.parse_args()
    root=args.models.resolve()
    if not root.is_dir():raise SystemExit('Supply the existing ComfyUI models directory')
    from transformers import BertTokenizerFast
    bert=root/'bert-base-uncased'
    if not bert.exists() and not (root/'bert-base-uncase/vocab.txt').exists():
        tok=BertTokenizerFast.from_pretrained('google-bert/bert-base-uncased')
        tok.save_pretrained(bert)
    if not args.translate:return
    target=root/'translation/opus-mt-zh-en'
    if target.exists():return
    from transformers import MarianMTModel,MarianTokenizer
    repo='Helsinki-NLP/opus-mt-zh-en'
    revision='98e1ce19b0864c30237324fcf01b91217f3b81e1'
    tokenizer=MarianTokenizer.from_pretrained(repo,revision=revision)
    model=MarianMTModel.from_pretrained(repo,revision=revision,weights_only=True)
    target.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        stage=Path(tmp)/'ready'
        model.save_pretrained(stage,safe_serialization=True)
        tokenizer.save_pretrained(stage)
        stage.rename(target)
if __name__=='__main__':main()
