/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * File > Export > MP4 video in the light version (item L6g of docs/LEVE.md): the encoder, on its own, which the page
 * downloads only to export a video. It is MuseScore Studio 4.7.6's VideoEncoder for FFmpeg 8 (the "v8" code of
 * src/framework/media/internal/ffmpeg/v8/videoencoder.cpp), with the same calls in the same order and the same
 * options, calling FFmpeg 8.1.3 and x264 linked in (the web prototype's build, tools/engine-probe/build-ffmpeg.sh)
 * instead of the user's DLLs. What differs: the frames come as RGBA from a canvas (the desktop gives a QImage in
 * BGRA; the conversion to YUV is the same swscale call), the files are in this module's own file system, and the
 * frame's buffer is FFmpeg's own, so that sending a frame does not copy it (item L6j4; the same video).
 *
 *   lv_open(path, width, height, fps, bitrate, gop)   VideoEncoder::open, "mp4"
 *   lv_frame(rgba)                                    VideoEncoder::encodeImage
 *   lv_clip(data, size, maxFrames)                    VideoEncoder::encodeVideo ("Made with MuseScore")
 *   lv_finish()                                       VideoEncoder::finishEncode
 *   lv_add_audio(audioPath)                           VideoEncoder::addAudio
 *   lv_close()                                        VideoEncoder::close
 */
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>

extern "C" {
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/imgutils.h>
#include <libavutil/opt.h>
#include <libswscale/swscale.h>
}

#include <emscripten/emscripten.h>

#define LOGE(text) std::fprintf(stderr, "levevideo: %s\n", text)

namespace {
struct MemoryReadContext {
    const uint8_t* data = nullptr;
    int64_t size = 0;
    int64_t pos = 0;
};

int memReadPacket(void* opaque, uint8_t* buf, int buf_size)
{
    auto* ctx = static_cast<MemoryReadContext*>(opaque);
    int64_t remaining = ctx->size - ctx->pos;
    int toRead = static_cast<int>(std::min(static_cast<int64_t>(buf_size), remaining));
    if (toRead <= 0) {
        return AVERROR_EOF;
    }
    memcpy(buf, ctx->data + ctx->pos, toRead);
    ctx->pos += toRead;
    return toRead;
}

int64_t memSeek(void* opaque, int64_t offset, int whence)
{
    auto* ctx = static_cast<MemoryReadContext*>(opaque);
    switch (whence) {
    case SEEK_SET: ctx->pos = offset;
        break;
    case SEEK_CUR: ctx->pos += offset;
        break;
    case SEEK_END: ctx->pos = ctx->size + offset;
        break;
    case AVSEEK_SIZE: return ctx->size;
    default: return -1;
    }
    if (ctx->pos < 0) {
        ctx->pos = 0;
    }
    if (ctx->pos > ctx->size) {
        ctx->pos = ctx->size;
    }
    return ctx->pos;
}

struct FFmpeg {
    int width = 0;
    int height = 0;
    unsigned int ptsCounter = 0;

    AVFormatContext* formatCtx = nullptr;
    AVStream* videoStream = nullptr;
    AVCodecContext* codecCtx = nullptr;
    const AVCodec* codec = nullptr;
    AVFrame* ppicture = nullptr;
    uint8_t* picture_buf = nullptr;
    SwsContext* img_convert_ctx = nullptr;
    AVPacket* pkt = nullptr;

    bool opened = false;
    bool finished = false;
};

FFmpeg s_ffmpeg;
FFmpeg* const m_ffmpeg = &s_ffmpeg;
std::string m_outputPath;

//! Writes what the encoder has ready (the loop of encodeImage, encodeVideo and finishEncode).
bool writePackets(int& ret)
{
    while (ret >= 0) {
        m_ffmpeg->pkt = av_packet_alloc();
        ret = avcodec_receive_packet(m_ffmpeg->codecCtx, m_ffmpeg->pkt);
        if (ret == AVERROR(EAGAIN) || ret == AVERROR_EOF) {
            av_packet_free(&m_ffmpeg->pkt);
            return true;
        } else if (ret < 0) {
            av_packet_free(&m_ffmpeg->pkt);
            LOGE("error during encoding");
            return false;
        }

        m_ffmpeg->pkt->pts = av_rescale_q(m_ffmpeg->ptsCounter, m_ffmpeg->codecCtx->time_base, m_ffmpeg->videoStream->time_base);
        m_ffmpeg->pkt->dts = av_rescale_q(m_ffmpeg->ptsCounter, m_ffmpeg->codecCtx->time_base, m_ffmpeg->videoStream->time_base);

        m_ffmpeg->ptsCounter++;

        ret = av_interleaved_write_frame(m_ffmpeg->formatCtx, m_ffmpeg->pkt);
        if (ret < 0) {
            av_packet_free(&m_ffmpeg->pkt);
            return false;
        }
        av_packet_free(&m_ffmpeg->pkt);
    }
    return true;
}
}

extern "C" {
EMSCRIPTEN_KEEPALIVE void lv_close();

//! VideoEncoder::open, with the options VideoWriter::write gives it (format "mp4").
EMSCRIPTEN_KEEPALIVE int lv_open(const char* fileName, int width, int height, int fps, int bitrate, int gop)
{
    m_ffmpeg->ptsCounter = 0;

    m_ffmpeg->width = width;
    m_ffmpeg->height = height;

    if (avformat_alloc_output_context2(&m_ffmpeg->formatCtx, nullptr, "mp4", fileName) < 0 || !m_ffmpeg->formatCtx) {
        LOGE("failed to allocate output context");
        return 0;
    }

    m_ffmpeg->videoStream = avformat_new_stream(m_ffmpeg->formatCtx, nullptr);
    if (!m_ffmpeg->videoStream) {
        LOGE("failed allocate stream");
        return 0;
    }

    m_ffmpeg->videoStream->time_base.den = fps;
    m_ffmpeg->videoStream->time_base.num = 1;

    m_ffmpeg->codec = avcodec_find_encoder(AV_CODEC_ID_H264);
    if (!m_ffmpeg->codec) {
        LOGE("not found codec");
        return 0;
    }
    m_ffmpeg->codecCtx = avcodec_alloc_context3(m_ffmpeg->codec);
    if (m_ffmpeg->codecCtx == nullptr) {
        LOGE("failed to allocate AV context");
        return 0;
    }

    m_ffmpeg->videoStream->codecpar->codec_type = AVMEDIA_TYPE_VIDEO;
    m_ffmpeg->videoStream->codecpar->codec_id = AV_CODEC_ID_H264;
    m_ffmpeg->videoStream->codecpar->width = width;
    m_ffmpeg->videoStream->codecpar->height = height;
    m_ffmpeg->videoStream->codecpar->format = AV_PIX_FMT_YUV420P;
    m_ffmpeg->videoStream->codecpar->bit_rate = bitrate;

    if (avcodec_parameters_to_context(m_ffmpeg->codecCtx, m_ffmpeg->videoStream->codecpar) < 0) {
        avcodec_free_context(&m_ffmpeg->codecCtx);
        LOGE("failed to set codec parameters from stream");
        return 0;
    }

    m_ffmpeg->codecCtx->profile = AV_PROFILE_H264_MAIN;
    m_ffmpeg->codecCtx->time_base.den = fps;
    m_ffmpeg->codecCtx->time_base.num = 1;
    m_ffmpeg->codecCtx->gop_size = gop;
    m_ffmpeg->codecCtx->thread_count = 10;
    m_ffmpeg->codecCtx->max_b_frames = 0;
    av_opt_set_int(m_ffmpeg->codecCtx, "b_strategy", 1, 0);

    m_ffmpeg->codecCtx->me_cmp = 1;
    m_ffmpeg->codecCtx->me_range = 16;
    av_opt_set_int(m_ffmpeg->codecCtx, "hex", 1, 0);

    m_ffmpeg->codecCtx->qmin = 10;
    m_ffmpeg->codecCtx->qmax = 51;
    av_opt_set_int(m_ffmpeg->codecCtx, "sc_threshold", 40, 0);
    m_ffmpeg->codecCtx->flags |= AV_CODEC_FLAG_LOOP_FILTER;
    m_ffmpeg->codecCtx->me_subpel_quality = 5;
    m_ffmpeg->codecCtx->i_quant_factor = 0.71f;
    m_ffmpeg->codecCtx->qcompress = 0.6f;
    m_ffmpeg->codecCtx->max_qdiff = 4;

    if (m_ffmpeg->formatCtx->oformat->flags & AVFMT_GLOBALHEADER) {
        m_ffmpeg->codecCtx->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
    }

    if (avcodec_open2(m_ffmpeg->codecCtx, m_ffmpeg->codec, nullptr) < 0) {
        LOGE("failed open codec");
        return 0;
    }

    if (avcodec_parameters_from_context(m_ffmpeg->videoStream->codecpar, m_ffmpeg->codecCtx) < 0) {
        avcodec_free_context(&m_ffmpeg->codecCtx);
        LOGE("failed to copy codec parameters to stream");
        return 0;
    }

    m_ffmpeg->ppicture = av_frame_alloc();
    if (!m_ffmpeg->ppicture) {
        LOGE("failed allocate frame");
        return 0;
    }

    m_ffmpeg->ppicture->width = width;
    m_ffmpeg->ppicture->height = height;
    m_ffmpeg->ppicture->format = AV_PIX_FMT_YUV420P;

    // The desktop points the frame at its own buffer (av_image_fill_arrays), and avcodec_send_frame then copies each
    // frame; a buffer of FFmpeg's own is passed by reference, a copy less (item L6j4: the same video).
    if (av_frame_get_buffer(m_ffmpeg->ppicture, 0) < 0) {
        LOGE("failed allocate frame buffer");
        return 0;
    }

    if (avio_open(&m_ffmpeg->formatCtx->pb, fileName, AVIO_FLAG_WRITE) < 0) {
        LOGE("failed open file");
        return 0;
    }

    if (avformat_write_header(m_ffmpeg->formatCtx, NULL) < 0) {
        LOGE("failed write AV header");
        return 0;
    }

    m_ffmpeg->opened = true;
    m_outputPath = fileName;
    return 1;
}

//! VideoEncoder::finishEncode
EMSCRIPTEN_KEEPALIVE void lv_finish()
{
    if (!m_ffmpeg->opened || m_ffmpeg->finished) {
        return;
    }

    int ret = avcodec_send_frame(m_ffmpeg->codecCtx, NULL);
    if (ret < 0) {
        LOGE("failed to flush encoder buffer");
        return;
    }
    if (!writePackets(ret)) {
        return;
    }

    av_write_trailer(m_ffmpeg->formatCtx);

    if (m_ffmpeg->formatCtx->pb) {
        avio_close(m_ffmpeg->formatCtx->pb);
        m_ffmpeg->formatCtx->pb = nullptr;
    }

    m_ffmpeg->finished = true;
}

//! VideoEncoder::close
EMSCRIPTEN_KEEPALIVE void lv_close()
{
    if (!m_ffmpeg->opened) {
        // as the desktop's open() leaves it when it fails half way: what was made goes too
        if (m_ffmpeg->codecCtx) {
            avcodec_free_context(&m_ffmpeg->codecCtx);
        }
        if (m_ffmpeg->formatCtx) {
            if (m_ffmpeg->formatCtx->pb) {
                avio_close(m_ffmpeg->formatCtx->pb);
            }
            avformat_free_context(m_ffmpeg->formatCtx);
            m_ffmpeg->formatCtx = nullptr;
        }
        return;
    }

    if (!m_ffmpeg->finished) {
        lv_finish();
    }

    avcodec_free_context(&m_ffmpeg->codecCtx);

    if (m_ffmpeg->picture_buf) {
        delete[] m_ffmpeg->picture_buf;
        m_ffmpeg->picture_buf = 0;
    }

    if (m_ffmpeg->ppicture) {
        av_frame_free(&m_ffmpeg->ppicture);
        m_ffmpeg->ppicture = 0;
    }

    if (m_ffmpeg->img_convert_ctx) {
        sws_freeContext(m_ffmpeg->img_convert_ctx);
        m_ffmpeg->img_convert_ctx = nullptr;
    }

    if (m_ffmpeg->formatCtx) {
        if (m_ffmpeg->formatCtx->pb) {
            avio_close(m_ffmpeg->formatCtx->pb);
            m_ffmpeg->formatCtx->pb = nullptr;
        }
        avformat_free_context(m_ffmpeg->formatCtx);
        m_ffmpeg->formatCtx = nullptr;
    }
    m_ffmpeg->opened = false;
    m_ffmpeg->finished = false;

    m_outputPath.clear();
}

//! VideoEncoder::encodeImage, with convertImage_sws: the frame is RGBA (a canvas's pixels), where the desktop's
//! QImage (Format_RGB32) is BGRA in memory; the same pixels, the same swscale conversion to YUV 4:2:0.
EMSCRIPTEN_KEEPALIVE int lv_frame(const uint8_t* rgba)
{
    if (!m_ffmpeg->opened) {
        return 0;
    }

    m_ffmpeg->img_convert_ctx = sws_getCachedContext(m_ffmpeg->img_convert_ctx, m_ffmpeg->width, m_ffmpeg->height, AV_PIX_FMT_RGBA,
                                                     m_ffmpeg->width, m_ffmpeg->height, AV_PIX_FMT_YUV420P, SWS_BICUBIC,
                                                     NULL, NULL, NULL);
    if (!m_ffmpeg->img_convert_ctx) {
        LOGE("failed initialize the conversion context");
        return 0;
    }

    const uint8_t* srcplanes[3] = { rgba, nullptr, nullptr };
    int srcstride[3] = { m_ffmpeg->width * 4, 0, 0 };
    if (av_frame_make_writable(m_ffmpeg->ppicture) < 0) {
        return 0;
    }
    sws_scale(m_ffmpeg->img_convert_ctx, srcplanes, srcstride, 0, m_ffmpeg->height, m_ffmpeg->ppicture->data,
              m_ffmpeg->ppicture->linesize);

    m_ffmpeg->ppicture->pts = av_rescale_q(m_ffmpeg->codecCtx->frame_num, m_ffmpeg->codecCtx->time_base,
                                           m_ffmpeg->videoStream->time_base);

    int ret = avcodec_send_frame(m_ffmpeg->codecCtx, m_ffmpeg->ppicture);
    if (ret < 0) {
        return 0;
    }
    return writePackets(ret) ? 1 : 0;
}

//! VideoEncoder::encodeVideo: the clip (video_made_with.mp4) decoded, scaled to the video's size and encoded, at
//! most `maxFrames` of its frames. Returns how many it encoded, or -1.
EMSCRIPTEN_KEEPALIVE int lv_clip(const uint8_t* data, int dataSize, int maxFrames)
{
    if (!m_ffmpeg->opened) {
        LOGE("encodeVideo: encoder not opened");
        return -1;
    }

    MemoryReadContext memCtx;
    memCtx.data = data;
    memCtx.size = static_cast<int64_t>(dataSize);
    memCtx.pos = 0;

    static constexpr int AVIO_BUF_SIZE = 4096;
    unsigned char* avioBuf = static_cast<unsigned char*>(av_malloc(AVIO_BUF_SIZE));
    if (!avioBuf) {
        LOGE("encodeVideo: failed to allocate avio buffer");
        return -1;
    }

    AVIOContext* avioCtx = avio_alloc_context(avioBuf, AVIO_BUF_SIZE, 0, &memCtx, memReadPacket, nullptr, memSeek);
    if (!avioCtx) {
        LOGE("encodeVideo: failed to allocate AVIOContext");
        return -1;
    }

    AVFormatContext* inputFmtCtx = avformat_alloc_context();
    if (!inputFmtCtx) {
        avio_context_free(&avioCtx);
        LOGE("encodeVideo: failed to allocate format context");
        return -1;
    }
    inputFmtCtx->pb = avioCtx;

    AVCodecContext* decodeCtx = nullptr;
    AVFrame* decodedFrame = nullptr;
    AVPacket* packet = nullptr;
    SwsContext* decSwsCtx = nullptr;

    // the desktop's DEFER
    auto cleanUp = [&]() {
        if (decSwsCtx) {
            sws_freeContext(decSwsCtx);
        }
        if (inputFmtCtx) {
            avformat_close_input(&inputFmtCtx);
        }
        if (avioCtx) {
            av_freep(&avioCtx->buffer);
            avio_context_free(&avioCtx);
        }
        if (decodeCtx) {
            avcodec_free_context(&decodeCtx);
        }
        if (decodedFrame) {
            av_frame_free(&decodedFrame);
        }
        if (packet) {
            av_packet_free(&packet);
        }
    };

    if (avformat_open_input(&inputFmtCtx, nullptr, nullptr, nullptr) < 0) {
        LOGE("encodeVideo: failed to open input from memory");
        cleanUp();
        return -1;
    }

    if (avformat_find_stream_info(inputFmtCtx, nullptr) < 0) {
        LOGE("encodeVideo: failed to find stream info");
        cleanUp();
        return -1;
    }

    int videoStreamIdx = -1;
    for (unsigned i = 0; i < inputFmtCtx->nb_streams; i++) {
        if (inputFmtCtx->streams[i]->codecpar->codec_type == AVMEDIA_TYPE_VIDEO) {
            videoStreamIdx = static_cast<int>(i);
            break;
        }
    }

    if (videoStreamIdx < 0) {
        LOGE("encodeVideo: no video stream found");
        cleanUp();
        return -1;
    }

    AVCodecParameters* codecPar = inputFmtCtx->streams[videoStreamIdx]->codecpar;

    const AVCodec* decoder = avcodec_find_decoder(codecPar->codec_id);
    if (!decoder) {
        LOGE("encodeVideo: decoder not found");
        cleanUp();
        return -1;
    }

    decodeCtx = avcodec_alloc_context3(decoder);
    if (!decodeCtx) {
        LOGE("encodeVideo: failed to allocate decoder context");
        cleanUp();
        return -1;
    }

    avcodec_parameters_to_context(decodeCtx, codecPar);

    if (avcodec_open2(decodeCtx, decoder, nullptr) < 0) {
        LOGE("encodeVideo: failed to open decoder");
        cleanUp();
        return -1;
    }

    decSwsCtx = sws_getCachedContext(nullptr, decodeCtx->width, decodeCtx->height, decodeCtx->pix_fmt,
                                     m_ffmpeg->width, m_ffmpeg->height, AV_PIX_FMT_YUV420P, SWS_BICUBIC, nullptr, nullptr, nullptr);

    if (!decSwsCtx) {
        LOGE("encodeVideo: failed to create sws context");
        cleanUp();
        return -1;
    }

    decodedFrame = av_frame_alloc();
    packet = av_packet_alloc();

    int framesEncoded = 0;
    bool done = false;

    auto encodeDecodedFrame = [&]() -> bool {
        if (av_frame_make_writable(m_ffmpeg->ppicture) < 0) {
            return false;
        }
        sws_scale(decSwsCtx, decodedFrame->data, decodedFrame->linesize, 0, decodedFrame->height,
                  m_ffmpeg->ppicture->data, m_ffmpeg->ppicture->linesize);

        m_ffmpeg->ppicture->pts = av_rescale_q(m_ffmpeg->codecCtx->frame_num, m_ffmpeg->codecCtx->time_base,
                                               m_ffmpeg->videoStream->time_base);

        int ret = avcodec_send_frame(m_ffmpeg->codecCtx, m_ffmpeg->ppicture);
        if (ret < 0) {
            return false;
        }

        while (ret >= 0) {
            AVPacket* outPkt = av_packet_alloc();
            ret = avcodec_receive_packet(m_ffmpeg->codecCtx, outPkt);
            if (ret == AVERROR(EAGAIN) || ret == AVERROR_EOF) {
                av_packet_free(&outPkt);
                break;
            }
            if (ret < 0) {
                av_packet_free(&outPkt);
                return false;
            }

            outPkt->pts = av_rescale_q(m_ffmpeg->ptsCounter, m_ffmpeg->codecCtx->time_base, m_ffmpeg->videoStream->time_base);
            outPkt->dts = av_rescale_q(m_ffmpeg->ptsCounter, m_ffmpeg->codecCtx->time_base, m_ffmpeg->videoStream->time_base);
            m_ffmpeg->ptsCounter++;

            av_interleaved_write_frame(m_ffmpeg->formatCtx, outPkt);
            av_packet_free(&outPkt);
        }

        framesEncoded++;
        if (maxFrames > 0 && framesEncoded >= maxFrames) {
            done = true;
        }

        return true;
    };

    while (!done && av_read_frame(inputFmtCtx, packet) >= 0) {
        if (packet->stream_index != videoStreamIdx) {
            av_packet_unref(packet);
            continue;
        }

        int ret = avcodec_send_packet(decodeCtx, packet);
        av_packet_unref(packet);

        while (!done && ret >= 0) {
            ret = avcodec_receive_frame(decodeCtx, decodedFrame);
            if (ret == AVERROR(EAGAIN) || ret == AVERROR_EOF) {
                break;
            }
            if (ret < 0) {
                LOGE("encodeVideo: error receiving decoded frame");
                cleanUp();
                return -1;
            }

            if (!encodeDecodedFrame()) {
                LOGE("encodeVideo: error encoding frame");
                cleanUp();
                return -1;
            }
        }
    }

    if (!done) {
        avcodec_send_packet(decodeCtx, nullptr);
        while (true) {
            int ret = avcodec_receive_frame(decodeCtx, decodedFrame);
            if (ret == AVERROR(EAGAIN) || ret == AVERROR_EOF) {
                break;
            }
            if (ret < 0 || !encodeDecodedFrame() || done) {
                break;
            }
        }
    }

    cleanUp();
    return framesEncoded;
}

//! VideoEncoder::addAudio: the AAC the audio engine wrote, put into the MP4 as it comes, through a temporary file
//! that then takes the video's place (std::rename, as the web prototype; the desktop copies it).
EMSCRIPTEN_KEEPALIVE int lv_add_audio(const char* audioPath)
{
    if (m_outputPath.empty()) {
        LOGE("addAudio: encoder was not opened or path not set");
        return 0;
    }

    const std::string videoPath = m_outputPath;
    const std::string tmpPath = m_outputPath + ".tmp";

    AVFormatContext* videoFmtCtx = nullptr;
    AVFormatContext* audioFmtCtx = nullptr;
    AVFormatContext* outputFmtCtx = nullptr;

    bool cleaned = false;
    auto cleanup = [&]() {
        if (cleaned) {
            return;
        }
        if (videoFmtCtx) {
            avformat_close_input(&videoFmtCtx);
        }
        if (audioFmtCtx) {
            avformat_close_input(&audioFmtCtx);
        }
        if (outputFmtCtx) {
            if (outputFmtCtx->pb) {
                avio_close(outputFmtCtx->pb);
                outputFmtCtx->pb = nullptr;
            }
            avformat_free_context(outputFmtCtx);
        }
        cleaned = true;
    };
    auto fail = [&](const char* text) {
        LOGE(text);
        cleanup();
        return 0;
    };

    if (avformat_open_input(&videoFmtCtx, videoPath.c_str(), nullptr, nullptr) < 0) {
        return fail("addAudio: failed to open video input");
    }
    if (avformat_find_stream_info(videoFmtCtx, nullptr) < 0) {
        return fail("addAudio: failed to find video stream info");
    }

    if (avformat_open_input(&audioFmtCtx, audioPath, nullptr, nullptr) < 0) {
        return fail("addAudio: failed to open audio input");
    }
    if (avformat_find_stream_info(audioFmtCtx, nullptr) < 0) {
        return fail("addAudio: failed to find audio stream info");
    }

    if (avformat_alloc_output_context2(&outputFmtCtx, nullptr, "mp4", tmpPath.c_str()) < 0 || !outputFmtCtx) {
        return fail("addAudio: failed to allocate output context");
    }

    int videoInIdx = -1;
    int audioInIdx = -1;
    int outVideoIdx = -1;
    int outAudioIdx = -1;

    for (unsigned i = 0; i < videoFmtCtx->nb_streams; i++) {
        if (videoFmtCtx->streams[i]->codecpar->codec_type == AVMEDIA_TYPE_VIDEO) {
            videoInIdx = static_cast<int>(i);
            AVStream* outStream = avformat_new_stream(outputFmtCtx, nullptr);
            if (!outStream) {
                return fail("addAudio: failed to create output video stream");
            }
            avcodec_parameters_copy(outStream->codecpar, videoFmtCtx->streams[i]->codecpar);
            outStream->codecpar->codec_tag = 0;
            outStream->time_base = videoFmtCtx->streams[i]->time_base;
            outVideoIdx = outStream->index;
            break;
        }
    }

    for (unsigned i = 0; i < audioFmtCtx->nb_streams; i++) {
        if (audioFmtCtx->streams[i]->codecpar->codec_type == AVMEDIA_TYPE_AUDIO) {
            audioInIdx = static_cast<int>(i);
            AVStream* outStream = avformat_new_stream(outputFmtCtx, nullptr);
            if (!outStream) {
                return fail("addAudio: failed to create output audio stream");
            }
            avcodec_parameters_copy(outStream->codecpar, audioFmtCtx->streams[i]->codecpar);
            outStream->codecpar->codec_tag = 0;
            outStream->time_base = audioFmtCtx->streams[i]->time_base;
            outAudioIdx = outStream->index;
            break;
        }
    }

    if (videoInIdx < 0 || audioInIdx < 0) {
        return fail("addAudio: could not find video or audio stream");
    }

    if (avio_open(&outputFmtCtx->pb, tmpPath.c_str(), AVIO_FLAG_WRITE) < 0) {
        return fail("addAudio: failed to open output file");
    }

    if (avformat_write_header(outputFmtCtx, nullptr) < 0) {
        return fail("addAudio: failed to write header");
    }

    AVPacket* pkt = av_packet_alloc();

    while (av_read_frame(videoFmtCtx, pkt) >= 0) {
        if (pkt->stream_index == videoInIdx) {
            pkt->stream_index = outVideoIdx;
            av_packet_rescale_ts(pkt, videoFmtCtx->streams[videoInIdx]->time_base, outputFmtCtx->streams[outVideoIdx]->time_base);
            pkt->pos = -1;
            av_interleaved_write_frame(outputFmtCtx, pkt);
        }
        av_packet_unref(pkt);
    }

    while (av_read_frame(audioFmtCtx, pkt) >= 0) {
        if (pkt->stream_index == audioInIdx) {
            pkt->stream_index = outAudioIdx;
            av_packet_rescale_ts(pkt, audioFmtCtx->streams[audioInIdx]->time_base, outputFmtCtx->streams[outAudioIdx]->time_base);
            pkt->pos = -1;
            av_interleaved_write_frame(outputFmtCtx, pkt);
        }
        av_packet_unref(pkt);
    }

    av_packet_free(&pkt);
    av_write_trailer(outputFmtCtx);

    cleanup();

    if (std::rename(tmpPath.c_str(), videoPath.c_str()) != 0) {
        LOGE("addAudio: failed to replace with muxed file");
        return 0;
    }
    return 1;
}
}
