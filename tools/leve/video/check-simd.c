// The WebAssembly SIMD routines of items L6j2, L6j3 and L6j4 (tools/leve/video/patches/) against the C they replace, on random
// inputs and the extremes: they must give the same results, so the video comes out the same. Run by check-simd.sh,
// which takes the SIMD code from the patched sources (between their "wasm-simd-* begin" and "end" lines) into *.inc.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wasm_simd128.h>

#define ALWAYS_INLINE inline __attribute__((always_inline))
#define av_always_inline ALWAYS_INLINE
typedef uint8_t pixel;
typedef int16_t dctcoef;
typedef uint16_t udctcoef;
#define FENC_STRIDE 16
#define FDEC_STRIDE 32
static inline int clip_u8(int v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
#define x264_clip_pixel clip_u8
#define av_clip_uint8 clip_u8
#define FFMIN(a, b) ((a) > (b) ? (b) : (a))
#define TAPFILTER(pix, d) ((pix)[x-2*d] + (pix)[x+3*d] - 5*((pix)[x-d] + (pix)[x+2*d]) + 20*((pix)[x] + (pix)[x+d]))
#define X264_SCAN8_0 (4+1*8)

#include "pixel.inc"
#include "mc.inc"
#include "swscale.inc"
#include "output.inc"
#include "dct.inc"
#include "quant.inc"
#include "input.inc"
#include "deblock.inc"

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

/* item L6j3 */
static uint64_t var_ref(pixel *pix, intptr_t i_stride, int w, int h)
{
    uint32_t sum = 0, sqr = 0;
    for (int y = 0; y < h; y++, pix += i_stride)
        for (int x = 0; x < w; x++) { sum += pix[x]; sqr += pix[x] * pix[x]; }
    return sum + ((uint64_t)sqr << 32);
}
static void sub4x4_dct_ref(dctcoef dct[16], pixel *pix1, pixel *pix2)
{
    dctcoef d[16], tmp[16];
    for (int y = 0; y < 4; y++)
        for (int x = 0; x < 4; x++) d[x + y * 4] = pix1[x + y * FENC_STRIDE] - pix2[x + y * FDEC_STRIDE];
    for (int i = 0; i < 4; i++) {
        int s03 = d[i*4+0] + d[i*4+3], s12 = d[i*4+1] + d[i*4+2], d03 = d[i*4+0] - d[i*4+3], d12 = d[i*4+1] - d[i*4+2];
        tmp[0*4+i] = s03 + s12; tmp[1*4+i] = 2*d03 + d12; tmp[2*4+i] = s03 - s12; tmp[3*4+i] = d03 - 2*d12;
    }
    for (int i = 0; i < 4; i++) {
        int s03 = tmp[i*4+0] + tmp[i*4+3], s12 = tmp[i*4+1] + tmp[i*4+2], d03 = tmp[i*4+0] - tmp[i*4+3], d12 = tmp[i*4+1] - tmp[i*4+2];
        dct[i*4+0] = s03 + s12; dct[i*4+1] = 2*d03 + d12; dct[i*4+2] = s03 - s12; dct[i*4+3] = d03 - 2*d12;
    }
}
#define QUANT_ONE(coef, mf, f) { \
    if ((coef) > 0) (coef) = ((f) + (uint32_t)(coef)) * (mf) >> 16; \
    else (coef) = -(int32_t)(((f) + (uint32_t)(-coef)) * (mf) >> 16); \
    nz |= (coef); }
static int quant_4x4_ref(dctcoef dct[16], udctcoef mf[16], udctcoef bias[16])
{
    int nz = 0;
    for (int i = 0; i < 16; i++) QUANT_ONE(dct[i], mf[i], bias[i]);
    return !!nz;
}
static void avg_ref(pixel *dst, intptr_t i_dst, pixel *src1, intptr_t i_src1, pixel *src2, intptr_t i_src2, int w, int h)
{
    for (int y = 0; y < h; y++, dst += i_dst, src1 += i_src1, src2 += i_src2)
        for (int x = 0; x < w; x++) dst[x] = (src1[x] + src2[x] + 1) >> 1;
}
static void weight_ref(pixel *dst, intptr_t i_dst, pixel *src, intptr_t i_src, int scale, int denom, int offset, int w, int h)
{
    for (int y = 0; y < h; y++, dst += i_dst, src += i_src)
        for (int x = 0; x < w; x++)
            dst[x] = denom >= 1 ? x264_clip_pixel(((src[x] * scale + (1 << (denom - 1))) >> denom) + offset)
                                : x264_clip_pixel(src[x] * scale + offset);
}
/* rgb16_32ToY_c_template and rgb16_32ToUV_half_c_template of RGB32 (bgr 0: r in the first byte) and BGR32 (bgr 1),
 * as FFmpeg's RGB16_32FUNCS give them (S = RGB2YUV_SHIFT + 8 = 23), in unsigned math as the C's wraps */
enum { RY, GY, BY, RU, GU, BU, RV, GV, BV };
static void y_ref(int16_t *dst, const uint8_t *src, int width, int bgr, const int32_t *tab)
{
    const int shr = bgr ? 16 : 0, shb = bgr ? 0 : 16, maskr = bgr ? 0xFF0000 : 0xFF, maskb = bgr ? 0xFF : 0xFF0000;
    const unsigned ry = (unsigned)tab[RY] << 8, gy = tab[GY], by = (unsigned)tab[BY] << 8;
    const unsigned rnd = (32u << 22) + (1 << 16);
    for (int i = 0; i < width; i++) {
        uint32_t u; memcpy(&u, src + 4 * i, 4);
        int px = u, b = (px & maskb) >> shb, g = px & 0xFF00, r = (px & maskr) >> shr;
        dst[i] = (ry * r + gy * g + by * b + rnd) >> 17;
    }
}
static void uv_half_ref(int16_t *dstU, int16_t *dstV, const uint8_t *src, int width, int bgr, const int32_t *tab)
{
    const int shr = bgr ? 16 : 0, shb = bgr ? 0 : 16;
    int maskr = bgr ? 0xFF0000 : 0xFF, maskb = bgr ? 0xFF : 0xFF0000, maskg = 0xFF00;
    const unsigned ru = (unsigned)tab[RU] << 8, gu = tab[GU], bu = (unsigned)tab[BU] << 8;
    const unsigned rv = (unsigned)tab[RV] << 8, gv = tab[GV], bv = (unsigned)tab[BV] << 8;
    const int maskgx = ~(maskr | maskb);
    const unsigned rnd = (256u << 23) + (1 << 17);
    maskr |= maskr << 1; maskb |= maskb << 1; maskg |= maskg << 1;
    for (int i = 0; i < width; i++) {
        uint32_t px0, px1; memcpy(&px0, src + 8 * i, 4); memcpy(&px1, src + 8 * i + 4, 4);
        int b, r, g = (px0 & maskgx) + (px1 & maskgx);
        int rb = px0 + px1 - g;
        b = (rb & maskb) >> shb;
        g = (g & maskg);
        r = (rb & maskr) >> shr;
        dstU[i] = (ru * r + gu * g + bu * b + rnd) >> 18;
        dstV[i] = (rv * r + gv * g + bv * b + rnd) >> 18;
    }
}

/* item L6j4 */
static void deinterleave_ref(pixel *dsta, intptr_t i_dsta, pixel *dstb, intptr_t i_dstb, pixel *src, intptr_t i_src, int w, int h)
{
    for (int y = 0; y < h; y++, dsta += i_dsta, dstb += i_dstb, src += i_src)
        for (int x = 0; x < w; x++) { dsta[x] = src[2 * x]; dstb[x] = src[2 * x + 1]; }
}
static void store_interleave_ref(pixel *dst, intptr_t i_dst, pixel *srcu, pixel *srcv, int h)
{
    for (int y = 0; y < h; y++, dst += i_dst, srcu += FDEC_STRIDE, srcv += FDEC_STRIDE)
        for (int x = 0; x < 8; x++) { dst[2 * x] = srcu[x]; dst[2 * x + 1] = srcv[x]; }
}
static void lowres_ref(pixel *src0, pixel *dst0, pixel *dsth, pixel *dstv, pixel *dstc, intptr_t src_stride, intptr_t dst_stride, int width, int height)
{
    for (int y = 0; y < height; y++) {
        pixel *src1 = src0 + src_stride, *src2 = src1 + src_stride;
        for (int x = 0; x < width; x++) {
#define FILTER(a,b,c,d) ((((a+b+1)>>1)+((c+d+1)>>1)+1)>>1)
            dst0[x] = FILTER(src0[2*x  ], src1[2*x  ], src0[2*x+1], src1[2*x+1]);
            dsth[x] = FILTER(src0[2*x+1], src1[2*x+1], src0[2*x+2], src1[2*x+2]);
            dstv[x] = FILTER(src1[2*x  ], src2[2*x  ], src1[2*x+1], src2[2*x+1]);
            dstc[x] = FILTER(src1[2*x+1], src2[2*x+1], src1[2*x+2], src2[2*x+2]);
#undef FILTER
        }
        src0 += src_stride * 2; dst0 += dst_stride; dsth += dst_stride; dstv += dst_stride; dstc += dst_stride;
    }
}
static void strength_ref(uint8_t nnz[48], int8_t ref[2][40], int16_t mv[2][40][2], uint8_t bs[2][8][4], int mvy_limit, int bframe)
{
    for (int dir = 0; dir < 2; dir++) {
        int s1 = dir ? 1 : 8, s2 = dir ? 8 : 1;
        for (int edge = 0; edge < 4; edge++)
            for (int i = 0, loc = X264_SCAN8_0 + edge * s2; i < 4; i++, loc += s1) {
                int locn = loc - s2;
                if (nnz[loc] || nnz[locn]) bs[dir][edge][i] = 2;
                else if (ref[0][loc] != ref[0][locn] || abs(mv[0][loc][0] - mv[0][locn][0]) >= 4 ||
                         abs(mv[0][loc][1] - mv[0][locn][1]) >= mvy_limit ||
                         (bframe && (ref[1][loc] != ref[1][locn] || abs(mv[1][loc][0] - mv[1][locn][0]) >= 4 ||
                                     abs(mv[1][loc][1] - mv[1][locn][1]) >= mvy_limit)))
                    bs[dir][edge][i] = 1;
                else bs[dir][edge][i] = 0;
            }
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
        /* item L6j4: the same width (16384 at each pixel's own position, sh 13) but for one pixel */
        if (t % 40 == 35) filter[rnd() % dstW] = r16(mode);
        if (t % 60 == 15) pos[rnd() % dstW] += 1;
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

    /* item L6j3: pixel_var, sub4x4_dct (one block and two side by side), quant_4x4, pixel_avg and mc_weight */
    n = 0;
    for (int t = 0; t < 100000; t++) {
        int mode = t % 3;
        for (int i = 0; i < 64 * 64; i++) { a[i] = rpix(mode); b[i] = rpix(mode == 2 ? 0 : mode); }
        if (t % 7 == 0) memset(b, 255, sizeof b), memset(a, 0, sizeof a);
        if (t % 11 == 0) memset(b, 0, sizeof b), memset(a, 255, sizeof a);
        intptr_t s1 = 16 + rnd() % 48, s2 = 16 + rnd() % 48;
        pixel *p1 = a + rnd() % 8, *p2 = b + rnd() % 8;
        const int vs[3][2] = { {16, 16}, {8, 16}, {8, 8} };
        for (int k = 0; k < 3; k++) {
            uint64_t r = var_ref(p1, s1, vs[k][0], vs[k][1]), w = wasm_var(p1, s1, vs[k][0], vs[k][1]);
            CHECK(r == w, "var %dx%d: %llx %llx\n", vs[k][0], vs[k][1], (unsigned long long)r, (unsigned long long)w);
            n++;
        }
        dctcoef d1[2][16], d2[2][16];
        sub4x4_dct_ref(d1[0], p1, p2);
        sub4x4_dct_ref(d1[1], p1 + 4, p2 + 4);
        memset(d2, 0x55, sizeof d2);
        wasm_sub_dct(d2[0], d2[1], p1, p2, 1);
        CHECK(!memcmp(d1, d2, sizeof d1), "sub_dct two blocks differs\n");
        memset(d2, 0x55, sizeof d2);
        wasm_sub_dct(d2[0], d2[0], p1, p2, 0);
        CHECK(!memcmp(d1[0], d2[0], sizeof d1[0]) && d2[1][0] == 0x5555, "sub_dct one block differs\n");
        n += 2;
        dctcoef q1[16], q2[16];
        udctcoef mf[16], bias[16];
        for (int i = 0; i < 16; i++) {
            q1[i] = t % 5 == 0 ? (int16_t)(rnd() % 2000) - 1000 : r16(mode);
            mf[i] = t % 3 == 0 ? 1 + rnd() % 16384 : (uint16_t)rnd();
            bias[i] = t % 3 == 0 ? rnd() % 1024 : (uint16_t)rnd();
            if (t % 13 == 0) q1[i] = 0;
        }
        memcpy(q2, q1, sizeof q1);
        int nr = quant_4x4_ref(q1, mf, bias), nw = wasm_quant_4x4(q2, mf, bias);
        CHECK(nr == nw && !memcmp(q1, q2, sizeof q1), "quant_4x4 differs (nz %d %d)\n", nr, nw);
        n++;
        static pixel o1[64 * 64], o2[64 * 64];
        const int ws[] = { 2, 4, 8, 12, 16, 20 };
        for (int k = 0; k < 6; k++) {
            int w = ws[k], h = 1 + rnd() % 16;
            memset(o1, 9, sizeof o1); memset(o2, 9, sizeof o2);
            avg_ref(o1, 64, p1, s1, p2, s2, w, h);
            wasm_pixel_avg(o2, 64, p1, s1, p2, s2, w, h);
            CHECK(!memcmp(o1, o2, sizeof o1), "pixel_avg %dx%d differs\n", w, h);
            int scale = t % 4 == 0 ? (int)(rnd() % 256) - 128 : t % 4 == 1 ? (int)(rnd() % 4096) - 2048 : (int)(rnd() % 128);
            int denom = rnd() % 8, offset = (int)(rnd() % 256) - 128;
            weight_ref(o1, 64, p1, s1, scale, denom, offset, w, h);
            wasm_mc_weight(o2, 64, p1, s1, scale, denom, offset, w, h);
            CHECK(!memcmp(o1, o2, sizeof o1), "mc_weight %dx%d (%d %d %d) differs\n", w, h, scale, denom, offset);
            /* in place, as after the average */
            weight_ref(o1, 64, o1, 64, scale, denom, offset, w, h);
            wasm_mc_weight(o2, 64, o2, 64, scale, denom, offset, w, h);
            CHECK(!memcmp(o1, o2, sizeof o1), "mc_weight in place %dx%d differs\n", w, h);
            n += 3;
        }
    }
    printf("pixel_var, sub4x4_dct, quant_4x4, pixel_avg, mc_weight: %ld checks\n", n);

    /* the RGBA to Y and to half-width U and V, with FFmpeg's BT.601 coefficients and random ones */
    for (int t = 0; t < 6000; t++) {
        int width = 1 + rnd() % 300, mode = t % 3, bgr = t & 1;
        if (t < 4) width = 1920;
        int32_t tab[9] = { 8414, 16519, 3208, -4865, -9528, 14392, 14392, -12061, -2332 };
        if (t % 4 >= 2)
            for (int i = 0; i < 9; i++) tab[i] = mode == 1 ? ((rnd() & 1) ? 32767 : -32768) : r16(0);
        uint8_t *src = malloc(8 * width + 16);
        for (int i = 0; i < 8 * width + 16; i++) src[i] = rpix(mode);
        int16_t *d1 = malloc(4 * width), *d2 = malloc(4 * width), *e1 = malloc(2 * width), *e2 = malloc(2 * width);
        y_ref(d1, src, 2 * width, bgr, tab);
        int i = rgb32ToY_wasm(d2, src, 2 * width, tab[bgr ? BY : RY], tab[GY], tab[bgr ? RY : BY], (32u << 22) + (1 << 16), 17);
        if (i < 2 * width) y_ref(d2 + i, src + 4 * i, 2 * width - i, bgr, tab);
        CHECK(!memcmp(d1, d2, 4 * width), "rgb32ToY %d bgr %d differs\n", 2 * width, bgr);
        uv_half_ref(d1, e1, src, width, bgr, tab);
        i = rgb32ToUV_half_wasm(d2, e2, src, width, tab[bgr ? BU : RU], tab[GU], tab[bgr ? RU : BU],
                                tab[bgr ? BV : RV], tab[GV], tab[bgr ? RV : BV], (256u << 23) + (1 << 17), 18);
        if (i < width) uv_half_ref(d2 + i, e2 + i, src + 8 * i, width - i, bgr, tab);
        CHECK(!memcmp(d1, d2, 2 * width) && !memcmp(e1, e2, 2 * width), "rgb32ToUV_half %d bgr %d differs\n", width, bgr);
        free(src); free(d1); free(d2); free(e1); free(e2);
    }
    printf("rgb32ToY, rgb32ToUV_half: 6000 rows each\n");

    /* item L6j4: the chroma's (de)interleaving, the lookahead's half-size planes and the deblocking strength */
    n = 0;
    for (int t = 0; t < 100000; t++) {
        int mode = t % 3;
        static pixel src[64 * 64], o1[64 * 64], o2[64 * 64];
        for (int i = 0; i < 64 * 64; i++) src[i] = rpix(mode);
        intptr_t s = 16 + rnd() % 48;
        int h = (t & 1) ? 8 : 16;
        pixel *p = src + rnd() % 8;
        for (int k = 0; k < 2; k++) {
            int stride = k ? FDEC_STRIDE : FENC_STRIDE;
            memset(o1, 9, sizeof o1); memset(o2, 9, sizeof o2);
            deinterleave_ref(o1, stride, o1 + stride / 2, stride, p, s, 8, h);
            wasm_load_deinterleave_chroma(o2, stride, p, s, h);
            CHECK(!memcmp(o1, o2, sizeof o1), "load_deinterleave_chroma stride %d height %d differs\n", stride, h);
            n++;
        }
        memset(o1, 9, sizeof o1); memset(o2, 9, sizeof o2);
        store_interleave_ref(o1 + 3, s, p, p + FDEC_STRIDE / 2, h / 2 + 1);
        wasm_store_interleave_chroma(o2 + 3, s, p, p + FDEC_STRIDE / 2, FDEC_STRIDE, h / 2 + 1);
        CHECK(!memcmp(o1, o2, sizeof o1), "store_interleave_chroma height %d differs\n", h / 2 + 1);
        n++;

        int8_t ref[2][40];
        int16_t mv[2][40][2];
        uint8_t nnz[48], b1[2][8][4], b2[2][8][4];
        for (int i = 0; i < 48; i++) nnz[i] = (rnd() % 4) ? 0 : (mode == 1 ? 255 : rnd() & 255);
        for (int l = 0; l < 2; l++)
            for (int i = 0; i < 40; i++) {
                ref[l][i] = (t % 5 == 0) ? (int8_t)rnd() : (rnd() % 6 ? 0 : (int)(rnd() % 3) - 2);
                for (int c = 0; c < 2; c++)
                    mv[l][i][c] = mode == 0 ? (int16_t)rnd() : mode == 1 ? ((rnd() & 1) ? 32767 : -32768) : (int16_t)(rnd() % 13) - 6;
            }
        int limit = (t & 2) ? 4 : 2, bframe = (t >> 2) & 1;
        memset(b1, 7, sizeof b1); memset(b2, 7, sizeof b2);
        strength_ref(nnz, ref, mv, b1, limit, bframe);
        wasm_deblock_strength(nnz, ref[0], ref[1], mv[0], mv[1], b2, limit, bframe);
        CHECK(!memcmp(b1, b2, sizeof b1), "deblock_strength (limit %d bframe %d) differs\n", limit, bframe);
        n++;
    }
    printf("load_deinterleave_chroma, store_interleave_chroma, deblock_strength: %ld checks\n", n);
    for (int t = 0; t < 600; t++) {
        int width = 1 + rnd() % 100, height = 1 + rnd() % 5, mode = t % 3;
        if (t < 3) width = 960 + 32, height = 3;
        intptr_t ss = 2 * width + 40 + rnd() % 8, ds = width + 8;
        pixel *src = malloc(ss * (2 * height + 2)), *o1 = malloc(4 * ds * height), *o2 = malloc(4 * ds * height);
        for (int i = 0; i < ss * (2 * height + 2); i++) src[i] = rpix(mode);
        memset(o1, 9, 4 * ds * height); memset(o2, 9, 4 * ds * height);
        lowres_ref(src, o1, o1 + ds * height, o1 + 2 * ds * height, o1 + 3 * ds * height, ss, ds, width, height);
        wasm_frame_init_lowres_core(src, o2, o2 + ds * height, o2 + 2 * ds * height, o2 + 3 * ds * height, ss, ds, width, height);
        CHECK(!memcmp(o1, o2, 4 * ds * height), "frame_init_lowres_core %dx%d differs\n", width, height);
        free(src); free(o1); free(o2);
    }
    printf("frame_init_lowres_core: 600 planes\n");
    printf(fails ? "FAILED: %d\n" : "all equal\n", fails);
    return fails != 0;
}
