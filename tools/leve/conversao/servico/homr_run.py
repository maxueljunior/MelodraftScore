# Item L28: homr with a number of threads for its models (HOMR_THREADS), as run-engine.sh starts it. By itself onnxruntime
# takes one thread for each processor of the machine and keeps them spinning while they wait: on 8 processors one photo
# spent 91 s of processor in 19 s, and several photos at once would only have held each other up. With 2 threads that sleep
# while they wait, the same photo takes about a seventh of the processor, and the score is the same, byte by byte.
import os
import sys

import onnxruntime

threads = int(os.environ.get('HOMR_THREADS') or 0)
if threads:
    class Session(onnxruntime.InferenceSession):
        def __init__(self, path_or_bytes, sess_options=None, *args, **kwargs):
            options = sess_options or onnxruntime.SessionOptions()
            options.intra_op_num_threads = threads
            options.add_session_config_entry('session.intra_op.allow_spinning', '0')
            super().__init__(path_or_bytes, options, *args, **kwargs)

    onnxruntime.InferenceSession = Session  # (before homr and RapidOCR are imported: both take it from here)

from homr.autocrop import on_white  # noqa: E402
from homr.main import main  # noqa: E402

for path in sys.argv[1:]:  # Item L38b: a see-through PNG over white
    if not path.startswith('-'):
        on_white(path)

sys.argv[0] = 'homr'
sys.exit(main())
