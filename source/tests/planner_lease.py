"""Do not run two planning engines during offline checks on this PC."""
from pathlib import Path
import msvcrt

def acquire():
    file=Path(__file__).resolve().parents[2]/'work/local-planning.lock'
    with_context=file.open('a+b')
    try:
        with_context.seek(0)
        msvcrt.locking(with_context.fileno(),msvcrt.LK_NBLCK,1)
    except OSError:
        with_context.close()
        print('Another isolated route test is active. Keep its reserved memory.',flush=True)
        raise SystemExit(10)
    return with_context
