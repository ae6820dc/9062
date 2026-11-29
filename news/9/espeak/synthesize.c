// SPDX-License-Identifier: GPL-3.0-or-later
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <espeak-ng/speak_lib.h>

static short *samples;
static size_t count;
static size_t capacity;
static bool allocation_failed;

static int collect(short *buffer, int length, espeak_EVENT *events)
{
    (void)events;
    if (!buffer || length <= 0)
        return 0;

    size_t needed = count + length;
    if (needed > capacity) {
        size_t new_capacity = needed * 2;
        short *new_samples = realloc(samples, new_capacity * sizeof(*samples));
        if (!new_samples) {
            allocation_failed = true;
            return 1;
        }
        samples = new_samples;
        capacity = new_capacity;
    }
    memcpy(samples + count, buffer, length * sizeof(*samples));
    count = needed;
    return 0;
}

int init_latin(void)
{
    int rate = espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 0, "/", espeakINITIALIZE_DONT_EXIT);
    if (rate <= 0 || espeak_SetVoiceByName("la") != EE_OK)
        return 0;
    espeak_SetSynthCallback(collect);
    return rate;
}

size_t speak_latin(const char *text)
{
    count = 0;
    allocation_failed = false;
    if (espeak_Synth(text, strlen(text) + 1, 0, POS_CHARACTER, 0,
                     espeakCHARS_UTF8 | espeakENDPAUSE, NULL, NULL) != EE_OK || allocation_failed)
        return 0;
    return count;
}

const short *get_samples(void)
{
    return samples;
}
