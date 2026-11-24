// The WebAssembly SIMD routines of item L6j2 (tools/leve/video/patches/) against the C they replace, on random inputs
// and the extremes: they must give the same results, so the video comes out the same. Run by check-simd.sh, which
// takes the SIMD code from the patched sources (between their "wasm-simd-* begin" and "end" lines) into *.inc.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wasm_simd128.h>

#define ALWAYS_INLINE inline __attribute__((always_inline))
#define av_always_inline ALWAYS_INLINE
typedef uint8_t pixel;
#define FENC_STRIDE 16
static inline int clip_u8(int v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
#define x264_clip_pixel clip_u8
#define av_clip_uint8 clip_u8
#define FFMIN(a, b) ((a) > (b) ? (b) : (a))
#define TAPFILTER(pix, d) ((pix)[x-2*d] + (pix)[x+3*d] - 5*((pix)[x-d] + (pix)[x+2*d]) + 20*((pix)[x] + (pix)[x+d]))

#include "pixel.inc"
#include "mc.inc"
#include "swscale.inc"
#include "output.inc"

static uint32_t rs = 12345;
static uint32_t rnd(void) { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return rs; }
static int rpix(int mode) { return mode == 0 ? rnd() & 255 : mode == 1 ? ((rnd() & 1) ? 255 : 0) : 120 + (rnd() % 16); }
static int16_t r16(int mode) { return mode == 0 ? (int16_t)rnd() : mode == 1 ? ((rnd() & 1) ? 32767 : -32768) : (int16_t)(rnd() % 4000) - 1000; }

/* ---- the C references, as in x264 and FFmpeg ---- */
static int sad_ref(pixel *pix1, intptr_t s1, pixel *pix2, intptr_t s2, int lx, int ly)
{
    int i_sum = 0;
    for (int y = 0; y < ly; y++) {
        for (int x = 0; x < lx; x++) i_sum += abs(pix1[x] - pix2[x]);
        pix1 += s1; pix2 += s2;
    }
    return i_sum;
}
typedef uint16_t sum_t;
typedef uint32_t sum2_t;
#define BITS_PER_SUM (8 * sizeof(sum_t))
#define HADAMARD4(d0, d1, d2, d3, s0, s1, s2, s3) {\
    sum2_t t0 = s0 + s1; sum2_t t1 = s0 - s1; sum2_t t2 = s2 + s3; sum2_t t3 = s2 - s3;\
    d0 = t0 + t2; d2 = t0 - t2; d1 = t1 + t3; d3 = t1 - t3; }
static sum2_t abs2(sum2_t a)
{
    sum2_t s = ((a >> (BITS_PER_SUM - 1)) & (((sum2_t)1 << BITS_PER_SUM) + 1)) * ((sum_t)-1);
    return (a + s) ^ s;
}
static int satd_8x4_ref(pixel *pix1, intptr_t i_pix1, pixel *pix2, intptr_t i_pix2)
{
    sum2_t tmp[4][4];
    sum2_t a0, a1, a2, a3;
    sum2_t sum = 0;
    for (int i = 0; i < 4; i++, pix1 += i_pix1, pix2 += i_pix2) {
        a0 = (sum2_t)(pix1[0] - pix2[0]) + ((sum2_t)(pix1[4] - pix2[4]) << BITS_PER_SUM);
        a1 = (sum2_t)(pix1[1] - pix2[1]) + ((sum2_t)(pix1[5] - pix2[5]) << BITS_PER_SUM);
        a2 = (sum2_t)(pix1[2] - pix2[2]) + ((sum2_t)(pix1[6] - pix2[6]) << BITS_PER_SUM);
        a3 = (sum2_t)(pix1[3] - pix2[3]) + ((sum2_t)(pix1[7] - pix2[7]) << BITS_PER_SUM);
        HADAMARD4(tmp[i][0], tmp[i][1], tmp[i][2], tmp[i][3], a0, a1, a2, a3);
    }
    for (int i = 0; i < 4; i++) {
        HADAMARD4(a0, a1, a2, a3, tmp[0][i], tmp[1][i], tmp[2][i], tmp[3][i]);
        sum += abs2(a0) + abs2(a1) + abs2(a2) + abs2(a3);
    }
    return (((sum_t)sum) + (sum >> BITS_PER_SUM)) >> 1;
}
static void hpel_ref(pixel *dsth, pixel *dstv, pixel *dstc, pixel *src, intptr_t stride, int width, int height, int16_t *buf)
{
    const int pad = 0;
    for (int y = 0; y < height; y++) {
        for (int x = -2; x < width + 3; x++) {
            int v = TAPFILTER(src, stride);
            dstv[x] = x264_clip_pixel((v + 16) >> 5);
            buf[x + 2] = v + pad;
        }
        for (int x = 0; x < width; x++) dstc[x] = x264_clip_pixel((TAPFILTER(buf + 2, 1) - 32 * pad + 512) >> 10);
        for (int x = 0; x < width; x++) dsth[x] = x264_clip_pixel((TAPFILTER(src, 1) + 16) >> 5);
        dsth += stride; dstv += stride; dstc += stride; src += stride;
    }
}
static void hscale_ref(int16_t *dst, int dstW, const uint16_t *src, const int16_t *filter, const int32_t *filterPos, int filterSize, int sh)
{
    for (int i = 0; i < dstW; i++) {
        int srcPos = filterPos[i];
        int val = 0;
        for (int j = 0; j < filterSize; j++) val += src[srcPos + j] * filter[filterSize * i + j];
        dst[i] = FFMIN(val >> sh, (1 << 15) - 1);
    }
}
static void planeX_ref(const int16_t *filter, int filterSize, const int16_t **src, uint8_t *dest, int dstW, const uint8_t *dither, int offset)
{
    for (int i = 0; i < dstW; i++) {
        int val = dither[(i + offset) & 7] << 12;
        for (int j = 0; j < filterSize; j++) val += (unsigned)(src[j][i] * filter[j]);
        dest[i] = av_clip_uint8(val >> 19);
    }
}
static void plane1_ref(const int16_t *src, uint8_t *dest, int dstW, const uint8_t *dither, int offset)
{
    for (int i = 0; i < dstW; i++) {
        int val = (src[i] + dither[(i + offset) & 7]) >> 7;
        dest[i] = av_clip_uint8(val);
    }
}

static int fails = 0;
#define CHECK(cond, ...) do { if (!(cond)) { if (fails++ < 20) printf(__VA_ARGS__); } } while (0)

int main(void)
{
    static pixel a[64 * 64], b[64 * 64];
    const int sizes[][2] = { {16, 16}, {16, 8}, {8, 16}, {8, 8}, {8, 4}, {4, 16}, {4, 8}, {4, 4} };
    long n = 0;
    for (int t = 0; t < 200000; t++) {
        int mode = t % 3;
        for (int i = 0; i < 64 * 64; i++) { a[i] = rpix(mode); b[i] = rpix(mode == 2 ? 0 : mode); }
        if (t % 7 == 0) memset(b, 255, sizeof b), memset(a, 0, sizeof a);
        intptr_t s1 = 16 + rnd() % 48, s2 = 16 + rnd() % 48;
        pixel *p1 = a + rnd() % 8, *p2 = b + rnd() % 8;
        for (int k = 0; k < 8; k++) {
            int lx = sizes[k][0], ly = sizes[k][1];
            int r = sad_ref(p1, s1, p2, s2, lx, ly), w = wasm_sad(p1, s1, p2, s2, lx, ly);
            CHECK(r == w, "sad %dx%d: %d %d\n", lx, ly, r, w);
            n++;
        }
        int r = satd_8x4_ref(p1, s1, p2, s2), w = wasm_satd_8x4(p1, s1, p2, s2);
        CHECK(r == w, "satd_8x4: %d %d\n", r, w);
        n++;
        /* the larger SATDs: the sum of the 8x4 blocks, as PIXEL_SATD_C */
        for (int k = 0; k < 4; k++) {
            int lx = sizes[k][0], ly = sizes[k][1], sum = 0;
            for (int y = 0; y < ly; y += 4)
                for (int x = 0; x < lx; x += 8) sum += satd_8x4_ref(p1 + y * s1 + x, s1, p2 + y * s2 + x, s2);
            w = wasm_satd(p1, s1, p2, s2, lx, ly);
            CHECK(sum == w, "satd %dx%d: %d %d\n", lx, ly, sum, w);
            n++;
        }
        /* sad_x3 and sad_x4: fenc with FENC_STRIDE */
        for (int k = 0; k < 8; k++) {
            int lx = sizes[k][0], ly = sizes[k][1], sc[4] = { -1, -1, -1, -1 };
            if (lx == 4 && ly == 16) continue;
            pixel *refs[4] = { p2, p2 + 1 + s2, b + 2 * s2 + 3, a + 5 };
            for (int nn = 3; nn <= 4; nn++) {
                wasm_sad_xn(nn, a + 64 * 40, refs, s2, sc, lx, ly);
                for (int q = 0; q < nn; q++) {
                    int rr = sad_ref(a + 64 * 40, FENC_STRIDE, refs[q], s2, lx, ly);
                    CHECK(rr == sc[q], "sad_x%d %dx%d [%d]: %d %d\n", nn, lx, ly, q, rr, sc[q]);
                }
                CHECK(nn == 4 || sc[3] == -1, "sad_x3 wrote a fourth score\n");
                n++;
            }
        }
    }
    printf("pixel: %ld checks\n", n);

    /* hpel_filter, on a padded plane as x264's */
    for (int t = 0; t < 300; t++) {
        int width = 1 + rnd() % 80, height = 1 + rnd() % 6, mode = t % 3;
        if (t < 3) width = 1920 + 64, height = 4;
        intptr_t stride = width + 64;
        int rows = height + 8;
        pixel *src = malloc(stride * rows);
        pixel *o1 = malloc(3 * stride * rows), *o2 = malloc(3 * stride * rows);
        int16_t *b1 = malloc((width + 64) * 2), *b2 = malloc((width + 64) * 2);
        for (int i = 0; i < stride * rows; i++) src[i] = rpix(mode);
        memset(o1, 7, 3 * stride * rows); memset(o2, 7, 3 * stride * rows);
        memset(b1, 0, (width + 64) * 2); memset(b2, 0, (width + 64) * 2);
        intptr_t off = 3 * stride + 32;
        hpel_ref(o1 + off, o1 + stride * rows + off, o1 + 2 * stride * rows + off, src + off, stride, width, height, b1 + 8);
        wasm_hpel_filter(o2 + off, o2 + stride * rows + off, o2 + 2 * stride * rows + off, src + off, stride, width, height, b2 + 8);
        CHECK(!memcmp(o1, o2, 3 * stride * rows), "hpel_filter %dx%d differs\n", width, height);
        CHECK(!memcmp(b1, b2, (width + 64) * 2), "hpel_filter buf %dx%d differs\n", width, height);
        free(src); free(o1); free(o2); free(b1); free(b2);
    }
    printf("hpel_filter: 300 planes\n");

    /* hScale16To15 with a filter of one tap */
    for (int t = 0; t < 3000; t++) {
        int dstW = 1 + rnd() % 300, mode = t % 3;
        if (t < 3) dstW = 1920;
        int sh = (t & 1) ? 13 : 7 + rnd() % 9;
        uint16_t *src = malloc((dstW + 16) * 2);
        int16_t *filter = malloc(dstW * 2), *d1 = malloc(dstW * 2), *d2 = malloc(dstW * 2);
        int32_t *pos = malloc((dstW + 3) * 4);
        for (int i = 0; i < dstW + 16; i++) src[i] = mode == 1 ? ((rnd() & 1) ? 65535 : 0) : mode == 2 ? rnd() % 32768 : (uint16_t)rnd();
        for (int i = 0; i < dstW; i++) {
            filter[i] = t % 5 == 0 ? 16384 : r16(mode);
            pos[i] = t % 4 == 0 ? (int)(rnd() % (dstW + 16)) : t % 4 == 1 ? i + (int)(rnd() % 2) : i;
        }
        hscale_ref(d1, dstW, src, filter, pos, 1, sh);
        hScale16To15_1_wasm(d2, dstW, src, filter, pos, sh);
        CHECK(!memcmp(d1, d2, dstW * 2), "hScale16To15 %d sh %d differs\n", dstW, sh);
        free(src); free(filter); free(d1); free(d2); free(pos);
    }
    printf("hScale16To15: 3000 rows\n");

    /* yuv2planeX_8 and yuv2plane1_8 */
    for (int t = 0; t < 3000; t++) {
        int dstW = 1 + rnd() % 300, mode = t % 3, fs = 1 + rnd() % 8, offset = rnd() % 8;
        if (t < 3) dstW = 1920;
        int16_t *lines[8], filter[8];
        uint8_t dither[8], *d1 = malloc(dstW), *d2 = malloc(dstW);
        for (int j = 0; j < 8; j++) {
            lines[j] = malloc(dstW * 2);
            for (int i = 0; i < dstW; i++) lines[j][i] = r16(mode);
            filter[j] = t % 5 == 0 ? (int16_t)(rnd() % 4096) : r16(mode);
            dither[j] = t % 2 ? 64 : rnd() & 255;
        }
        planeX_ref(filter, fs, (const int16_t **)lines, d1, dstW, dither, offset);
        int i = yuv2planeX_8_wasm(filter, fs, (const int16_t **)lines, d2, dstW, dither, offset);
        for (; i < dstW; i++) {
            int val = dither[(i + offset) & 7] << 12;
            for (int j = 0; j < fs; j++) val += (unsigned)(lines[j][i] * filter[j]);
            d2[i] = av_clip_uint8(val >> 19);
        }
        CHECK(!memcmp(d1, d2, dstW), "yuv2planeX_8 %d fs %d differs\n", dstW, fs);
        plane1_ref(lines[0], d1, dstW, dither, offset);
        i = yuv2plane1_8_wasm(lines[0], d2, dstW, dither, offset);
        for (; i < dstW; i++) d2[i] = av_clip_uint8((lines[0][i] + dither[(i + offset) & 7]) >> 7);
        CHECK(!memcmp(d1, d2, dstW), "yuv2plane1_8 %d differs\n", dstW);
        for (int j = 0; j < 8; j++) free(lines[j]);
        free(d1); free(d2);
    }
    printf("yuv2planeX_8, yuv2plane1_8: 3000 rows each\n");
    printf(fails ? "FAILED: %d\n" : "all equal\n", fails);
    return fails != 0;
}
