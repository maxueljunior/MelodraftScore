#!/bin/bash
# Item L23b: one conversion, as server.mjs asks for it: run-engine.sh <engine> <job dir> <input>...
# Writes the result in <job dir>/out/ and GNU time's "%M %e %U %S" (peak KB, wall, user and system seconds) in
# <job dir>/stats.txt. Exits 0 with a result, 2 when no music was found, anything else on a failure. Runs below the
# service in priority (nice), inside the container's limits (Coolify: 1.5 processors, 3 GB). Whatever a program writes
# in its home (Audiveris' settings, logs and caches) stays in the job's folder, which the service deletes.
set -u
engine=$1
dir=$2
shift 2
out=$dir/out
first=$1
mkdir -p "$out" "$dir/home" "$dir/tmp"
export HOME=$dir/home XDG_CONFIG_HOME=$dir/home/.config XDG_DATA_HOME=$dir/home/.local/share XDG_CACHE_HOME=$dir/home/.cache
# Java takes its home from the system, not from HOME: Audiveris' Java would leave there the libraries it unpacks
# (Tesseract and Leptonica, 14 MB) and its font list.
export JAVA_TOOL_OPTIONS="-Duser.home=$dir/home -Djava.io.tmpdir=$dir/tmp -XX:-UsePerfData"
# Item L23t: the temporary files too (MT3 and Basic Pitch write the whole audio in one), so they go with the job's folder
# also when the program is stopped halfway.
export TMPDIR=$dir/tmp
# Item L23t: should the container's memory end, the conversion goes, not the service.
echo 1000 2>/dev/null > /proc/self/oom_score_adj || true
# Item L23h2: the audio programs (Transkun, MT3) run below the score programs (homr, Audiveris), so a photo sent while a
# long audio file converts takes most of the container's processor (queue.mjs runs the two lanes side by side).
case $engine in transkun|mt3|basicpitch) level=19 ;; *) level=10 ;; esac
timed() { /usr/bin/time -o "$dir/stats.txt" -f '%M %e %U %S' nice -n $level "$@"; }

case $engine in
homr)
    # homr writes <first input>.musicxml next to the inputs (and a PNG of each page of a PDF, deleted with them).
    # Item L23m: with the title (RapidOCR above the top staff) and the composer (homr_patch.py); HOMR_TITLE=0 (the service,
    # when the memory isn't there for it: queue.mjs), without.
    # The title is read in a thread of its own; glibc gives each thread its own memory arenas, so fewer of them
    # (HOMR_ARENAS, 0 for glibc's default).
    if [ "${HOMR_ARENAS:-2}" != 0 ]; then export MALLOC_ARENA_MAX=${HOMR_ARENAS:-2}; fi
    # Item L28: 2 threads for its models (homr_run.py), so that several photos convert at once.
    export HOMR_THREADS=${HOMR_THREADS:-2}
    if [ "${HOMR_TITLE:-1}" = 0 ]; then set -- --no-title "$@"; fi
    timed /opt/homr/bin/python /app/homr_run.py "$@"
    code=$?
    result=${first%.*}.musicxml
    if [ -f "$result" ]; then mv "$result" "$out/result.musicxml"; fi
    exit $code
    ;;
audiveris)
    timed /opt/audiveris/bin/Audiveris -batch -export -output "$dir/work" -- "$@"
    code=$?
    # One .mxl per movement (name.mxl, or name.mvt1.mxl, name.mvt2.mxl...): the first one.
    result=$(find "$dir/work" -name '*.mxl' | sort | head -n 1)
    if [ -n "$result" ]; then mv "$result" "$out/result.mxl"; exit 0; fi
    if [ $code -eq 0 ]; then exit 2; fi
    exit $code
    ;;
transkun)
    timed /opt/transkun/bin/python /app/transkun_run.py "$1" "$out/result.mid"
    exit $?
    ;;
mt3)
    # Item L23h2: any other instrument or voice; one track per instrument (mt3_run.py). L23k: librosa's code as numba
    # compiled it when the image was built (Dockerfile), not compiled again in each run. L41: with YourMT3+ beside it, when
    # the service has its weights (YMT3_MODEL), and as before without them (both_run.py).
    export NUMBA_CACHE_DIR=/opt/numba-cache
    timed /opt/mt3/bin/python /app/both_run.py "$1" "$out/result.mid"
    exit $?
    ;;
basicpitch)
    # Item L23k2: a solo voice, one note at a time, on the beats of the audio (basicpitch_run.py).
    export NUMBA_CACHE_DIR=/opt/numba-cache
    timed /opt/mt3/bin/python /app/basicpitch_run.py "$1" "$out/result.mid"
    exit $?
    ;;
*)
    echo "unknown engine $engine" >&2
    exit 64
    ;;
esac
