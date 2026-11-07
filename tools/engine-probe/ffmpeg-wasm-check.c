// Checks the FFmpeg and x264 built for WebAssembly by build-ffmpeg.sh (item 2c3), outside the app:
// encodes frames as MuseScore's VideoEncoder::open and encodeImage do (src/framework/media/internal/
// ffmpeg/v8/videoencoder.cpp: libx264, Main profile, gop fps/2, no B-frames, the same options), then
// decodes the first frames of a second MP4 into the same stream, as encodeVideo does with
// video_made_with.mp4, and says how long each part took. Run with node (NODERAWFS):
//   emcc -O3 ffmpeg-wasm-check.c -I$P/include -L$P/lib -lavformat -lavcodec -lswscale -lswresample -lavutil -lx264 \
//        -sNODERAWFS -sALLOW_MEMORY_GROWTH -o check.js && node check.js out.mp4 made_with.mp4 <frames> <width> <height>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/imgutils.h>
#include <libavutil/opt.h>
#include <libswscale/swscale.h>

static double now(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec + ts.tv_nsec / 1e9;
}

static AVFormatContext* fmt;
static AVStream* st;
static AVCodecContext* enc;
static AVFrame* pic;
static unsigned pts;

static void writePackets(void)
{
    AVPacket* pkt = av_packet_alloc();
    while (avcodec_receive_packet(enc, pkt) == 0) {
        pkt->pts = pkt->dts = av_rescale_q(pts++, enc->time_base, st->time_base);
        av_interleaved_write_frame(fmt, pkt);
    }
    av_packet_free(&pkt);
}

int main(int argc, char** argv)
{
    const char* out = argc > 1 ? argv[1] : "out.mp4";
    const char* tail = argc > 2 ? argv[2] : NULL;
    int frames = argc > 3 ? atoi(argv[3]) : 48;
    int w = argc > 4 ? atoi(argv[4]) : 1920;
    int h = argc > 5 ? atoi(argv[5]) : 1080;
    int fps = 24;

    if (avformat_alloc_output_context2(&fmt, NULL, "mp4", out) < 0) { puts("no mp4 muxer"); return 1; }
    st = avformat_new_stream(fmt, NULL);
    st->time_base = (AVRational){ 1, fps };
    const AVCodec* codec = avcodec_find_encoder(AV_CODEC_ID_H264);
    if (!codec) { puts("no h264 encoder"); return 1; }
    printf("encoder: %s\n", codec->name);
    enc = avcodec_alloc_context3(codec);
    st->codecpar->codec_type = AVMEDIA_TYPE_VIDEO;
    st->codecpar->codec_id = AV_CODEC_ID_H264;
    st->codecpar->width = w;
    st->codecpar->height = h;
    st->codecpar->format = AV_PIX_FMT_YUV420P;
    st->codecpar->bit_rate = 10000000;
    avcodec_parameters_to_context(enc, st->codecpar);
    enc->profile = AV_PROFILE_H264_MAIN;
    enc->time_base = (AVRational){ 1, fps };
    enc->gop_size = fps / 2;
    enc->thread_count = 10;
    enc->max_b_frames = 0;
    av_opt_set_int(enc, "b_strategy", 1, 0);
    enc->me_cmp = 1;
    enc->me_range = 16;
    av_opt_set_int(enc, "hex", 1, 0);
    enc->qmin = 10;
    enc->qmax = 51;
    av_opt_set_int(enc, "sc_threshold", 40, 0);
    enc->flags |= AV_CODEC_FLAG_LOOP_FILTER;
    enc->me_subpel_quality = 5;
    enc->i_quant_factor = 0.71f;
    enc->qcompress = 0.6f;
    enc->max_qdiff = 4;
    if (fmt->oformat->flags & AVFMT_GLOBALHEADER) {
        enc->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
    }
    if (avcodec_open2(enc, codec, NULL) < 0) { puts("open failed"); return 1; }
    avcodec_parameters_from_context(st->codecpar, enc);
    pic = av_frame_alloc();
    pic->width = w; pic->height = h; pic->format = AV_PIX_FMT_YUV420P;
    uint8_t* buf = malloc(av_image_get_buffer_size(AV_PIX_FMT_YUV420P, w, h, 1));
    av_image_fill_arrays(pic->data, pic->linesize, buf, AV_PIX_FMT_YUV420P, w, h, 1);
    if (avio_open(&fmt->pb, out, AVIO_FLAG_WRITE) < 0) { puts("avio_open failed"); return 1; }
    avformat_write_header(fmt, NULL);

    // Frames like the score's: white page with black lines, and a moving bar (the cursor)
    uint8_t* rgb = malloc((size_t)w * h * 4);
    struct SwsContext* sws = NULL;
    double t0 = now(), tScale = 0;
    for (int f = 0; f < frames; f++) {
        for (int y = 0; y < h; y++) {
            uint32_t* row = (uint32_t*)(rgb + (size_t)y * w * 4);
            for (int x = 0; x < w; x++) {
                int line = (y % 40) < 2 && x > 100 && x < w - 100;
                int cursor = x > 100 + f * 10 && x < 130 + f * 10;
                row[x] = line ? 0xff000000 : cursor ? 0xff7fb0e0 : 0xffffffff;
            }
        }
        double ts = now();
        sws = sws_getCachedContext(sws, w, h, AV_PIX_FMT_BGRA, w, h, AV_PIX_FMT_YUV420P, SWS_BICUBIC, NULL, NULL, NULL);
        const uint8_t* src[1] = { rgb };
        int stride[1] = { w * 4 };
        sws_scale(sws, src, stride, 0, h, pic->data, pic->linesize);
        tScale += now() - ts;
        pic->pts = av_rescale_q(enc->frame_num, enc->time_base, st->time_base);
        avcodec_send_frame(enc, pic);
        writePackets();
    }
    double tFrames = now() - t0;
    printf("%d frames %dx%d: %.2f s (%.2f fps), of which RGB->YUV %.2f s\n", frames, w, h, tFrames, frames / tFrames, tScale);

    if (tail) {
        double t1 = now();
        AVFormatContext* in = NULL;
        if (avformat_open_input(&in, tail, NULL, NULL) < 0 || avformat_find_stream_info(in, NULL) < 0) { puts("can't open tail"); return 1; }
        AVCodecParameters* par = in->streams[0]->codecpar;
        const AVCodec* dec = avcodec_find_decoder(par->codec_id);
        AVCodecContext* dctx = avcodec_alloc_context3(dec);
        avcodec_parameters_to_context(dctx, par);
        avcodec_open2(dctx, dec, NULL);
        struct SwsContext* dsws = sws_getCachedContext(NULL, dctx->width, dctx->height, dctx->pix_fmt, w, h, AV_PIX_FMT_YUV420P, SWS_BICUBIC, NULL, NULL, NULL);
        AVFrame* df = av_frame_alloc();
        AVPacket* p = av_packet_alloc();
        int n = 0;
        while (n < 72 && av_read_frame(in, p) >= 0) {
            avcodec_send_packet(dctx, p);
            av_packet_unref(p);
            while (n < 72 && avcodec_receive_frame(dctx, df) == 0) {
                sws_scale(dsws, (const uint8_t* const*)df->data, df->linesize, 0, df->height, pic->data, pic->linesize);
                pic->pts = av_rescale_q(enc->frame_num, enc->time_base, st->time_base);
                avcodec_send_frame(enc, pic);
                writePackets();
                n++;
            }
        }
        printf("tail: %d frames from %dx%d %s: %.2f s\n", n, dctx->width, dctx->height, dec->name, now() - t1);
    }

    avcodec_send_frame(enc, NULL);
    writePackets();
    av_write_trailer(fmt);
    avio_close(fmt->pb);
    printf("total %.2f s\n", now() - t0);
    return 0;
}
