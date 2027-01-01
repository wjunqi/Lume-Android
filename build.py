"""Build Lume using JDK 17/21 and Android SDK 35. Standard library only."""
import os, secrets, shutil, subprocess, tempfile, zipfile, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
MAIN = ROOT / 'app/src/main'
SDK = Path(os.getenv('ANDROID_HOME') or os.getenv('ANDROID_SDK_ROOT','sdk'))
TOOLS = Path(os.getenv('LUME_BUILD_TOOLS', SDK/'build-tools/35.0.0')).resolve()
API = Path(os.getenv('LUME_ANDROID_JAR', SDK/'platforms/android-35/android.jar')).resolve()
JDK = Path(os.environ['JAVA_HOME']) / 'bin'
EXE = '.exe' if os.name == 'nt' else ''
out = ROOT / 'build'
out.mkdir(exist_ok=True)
apk = out/'Lume-0.3.0.apk'
keys = Path(os.environ.get('LUME_SIGN_DIR', ROOT/'.private')).resolve()
keys.mkdir(mode=0o700, parents=True, exist_ok=True)
store, password = keys/'Lume.p12',keys/'keystore.pass'

def run(*args):
    subprocess.run([str(a) for a in args],check=True)

def java(tool,*args):
    run(JDK/(tool+EXE),*args)

def sign_tool(*args):
    java('java','-jar',TOOLS/'lib/apksigner.jar',*args)

if not API.is_file() or not (TOOLS/'lib/d8.jar').is_file():
    raise SystemExit('Set ANDROID_HOME with Android platform 35 and Build Tools 35.0.0 installed.')
with tempfile.TemporaryDirectory(dir=out) as temp:
    tmp=Path(temp)
    classes,gen,dex = (tmp/x for x in ('classes','generated','dex'))
    for d in (classes,gen,dex): d.mkdir()
    aapt=TOOLS/('aapt2'+EXE)
    run(aapt,'compile','--dir',MAIN/'res','-o',tmp/'res.zip')
    run(aapt,'link','-I',API,'--java',gen,'--manifest',MAIN/'AndroidManifest.xml',
        '-A', MAIN/'assets','-o',tmp/'app.apk',tmp/'res.zip')
    java('javac','-encoding','UTF-8','-g:none','-source','8','-target','8',
        '-bootclasspath',os.pathsep.join(map(str,[API,TOOLS/'core-lambda-stubs.jar'])),
        '-d', classes,*(MAIN/'java').rglob('*.java'),*gen.rglob('*.java'))
    with zipfile.ZipFile(tmp/'code.jar','w') as jar:
        for f in classes.rglob('*.class'): jar.write(f,f.relative_to(classes).as_posix())
    java('java','-cp',TOOLS/'lib/d8.jar','com.android.tools.r8.D8','--release',
        '--min-api','26','--lib',API,'--output',dex,tmp/'code.jar')
    with zipfile.ZipFile(tmp/'app.apk','a') as package:
        for f in dex.glob('*.dex'): package.write(f,f.name)
    run(TOOLS/('zipalign'+EXE),'-f','4',tmp/'app.apk',tmp/'aligned.apk')
    if not store.exists() and not password.exists():
        password.write_text(secrets.token_hex(28),encoding='ascii')
        password.chmod(0o600)
    if not password.exists(): raise SystemExit('Missing keystore.pass. Restore the signing backup.')
    os.environ['LUME_PASS']=password.read_text(encoding='ascii').strip()
    if not store.exists():
        java('keytool','-genkeypair','-keystore',store,'-storetype','PKCS12','-alias','lume',
             '-storepass:env','LUME_PASS','-keypass:env','LUME_PASS','-keyalg','RSA','-keysize','3072',
             '-sigalg','SHA256withRSA','-validity','10950','-dname','CN=Lume Android,O=Lume')
    sign_tool('sign','--ks',store,'--ks-key-alias','lume','--ks-pass','env:LUME_PASS',
              '--v4-signing-enabled','false','--out',tmp/'signed.apk',tmp/'aligned.apk')
    sign_tool('verify','--verbose','--print-certs',tmp/'signed.apk')
    run(TOOLS/('zipalign'+EXE),'-c','4',tmp/'signed.apk')
    shutil.copyfile(tmp/'signed.apk',apk)
    digest=hashlib.sha256(apk.read_bytes()).hexdigest()
    (out/'SHA256SUMS.txt').write_text(digest+'  '+apk.name+'\n', encoding='ascii')
    print(apk.name,digest)
