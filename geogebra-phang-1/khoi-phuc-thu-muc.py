import os,sys
here=os.path.dirname(os.path.abspath(__file__)); out=os.path.join(here,"geogebra-main")
for f in os.listdir(here):
    if "__" in f and not f.startswith("."):
        dst=os.path.join(out,*f.split("__")); os.makedirs(os.path.dirname(dst),exist_ok=True)
        os.replace(os.path.join(here,f),dst)
print("Xong:",out)
