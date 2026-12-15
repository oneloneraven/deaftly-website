---
title: "Part I: The Engine and Model"
description: "How Deaftly's on-device transcription was built and tested: choosing a speech engine and model, and how accurate it is on a phone."
author: "Nix Crabtree, Founder"
---

# Part I: The Engine and Model

## Abstract

Deaftly is an Android app that helps deaf people communicate quickly with hearing people through text. Its Transcribe feature turns a hearing person's speech into text on the phone, with no audio leaving the device. This paper describes how the speech engine and model were chosen, and a re-evaluation of the shipped system on a phone with two corpora: 819 clips of read British, Irish and Indian English speech with added café, street and station noise, and 9,228 segments of conversational speech in 24 accents of English from video calls. On the read speech, the shipped system's word error rate is 4.4% (95% interval 3.4% to 5.5%). On the held-out half of the conversational speech it is 25.1%; only 0.5% of those reference words are rare words or names. [Part II](/help/articles/squiggle-whack-a-mole/) covers what we tried in order to catch and correct the mistakes that remain.

## 1. Introduction

Deaftly's first communication feature was **side by side** chat: two people share one phone and take turns to type. G, a deaf collaborator on the project, asked for transcription as well. In their experience, hearing people are far more conversational when they can just speak. If a hearing person's speech appears as text on their side of the chat, and the deaf person replies by typing on theirs, a conversation can flow without switching between a transcription app and a notes app.

Two constraints were set before any code was written:

- **Speech is turned into text on the phone.** Deaftly does not transfer or store private data, such as a recording of someone's voice, off the device without a good reason and clear, informed consent.
- **Every supplier is screened.** One Lone Raven screens the providers and publishers of the technology it uses, as described in our [ethics statement](/ethics/).

The second constraint ruled out Android's built-in recogniser, which on most phones is Google's. Google is a target of the [BDS movement](https://bdsmovement.net/no-tech-oppression-apartheid-or-genocide), and the recogniser is a closed process with its own network access. It was still measured, as the reference to beat.

This paper asks which open speech engine and model, small enough to ship inside an app, is accurate and fast enough on a phone (Sections 4 and 5). [Part II](/help/articles/squiggle-whack-a-mole/) asks whether the app can show the reader which words it may have misheard, and whether those mistakes can be corrected.

## 2. The system as shipped

Transcribe uses sherpa-ncnn, an open-source streaming speech recognition engine from the k2-fsa project, running on Tencent's ncnn neural network library, which the app already uses for reading text with the camera. The model is a streaming Zipformer transducer trained by k2-fsa on LibriSpeech and GigaSpeech. Its files total 141,314,929 bytes.

Audio from the microphone is fed to the engine in chunks of 100 ms. The engine runs the model once and passes its output to two decoders:

- **Greedy search** takes the single most likely word piece at each step. It writes the text the reader sees and decides when a message ends.
- **Modified beam search** keeps 4 hypotheses with their scores. It runs alongside and is used only to find words that may be wrong and to suggest alternatives. It never changes the text.

A message ends after 2.0 seconds of silence following speech, after 2.4 seconds of silence with nothing decoded, or after 20 seconds of continuous speech. The engine uses 2 threads, and stores numbers in bfloat16 (Section 5.5 explains why). The model writes in capitals, so the app converts each message to sentence case, then converts American spellings to the spelling of the phone's English, using VarCon.

Each word of a message may be **marked** with a wavy underline. The reader chooses how much is marked:

<div class="table-scroll" role="region" aria-label="Marking levels" tabindex="0">

| Level | What is marked |
|---|---|
| Off | Nothing. |
| Made-up words | Words that are not in the app's word list (SCOWL, up to level 60). |
| Very similar sounds (default) | Also words where a beam hypothesis scoring within 1.0 (log-probability) of the best one has a different word in that position. |
| Similar sounds | The same, within 2.0. |

</div>

Tapping a marked word shows up to three alternatives: the beam's own alternatives first, then words that sound alike (Double Metaphone) or are within two letters of it, from the word list up to level 70, ordered by how well they sound alike and then by how common they are.

<figure class="diagram"><svg viewBox="0 0 440 592" role="img" aria-labelledby="figure-1-title figure-1-desc"><title id="figure-1-title">The shipped voice typing pipeline</title><desc id="figure-1-desc">Microphone audio goes to the recogniser, which runs greedy search and beam search side by side. Greedy search gives the text shown and ends each message; beam search gives hypotheses with scores. Both go through clean-up and British spelling. Two marking rules then run side by side: made-up words not in SCOWL up to level 60, and disagreement with a hypothesis within the margin. The marks are merged and given up to three alternatives, and the message is shown with wavy marks.</desc><defs><marker id="figure-1-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="diagram-head" d="M2 1L8 5L2 9"/></marker></defs><rect class="diagram-box" x="60" y="10" width="320" height="52" rx="10"/><text class="diagram-title" x="220" y="29" text-anchor="middle" dominant-baseline="central">Microphone audio</text><text class="diagram-sub" x="220" y="47" text-anchor="middle" dominant-baseline="central">16 kHz, 100 ms chunks</text><path class="diagram-line" d="M220 62V86" marker-end="url(#figure-1-arrow)"/><rect class="diagram-engine" x="60" y="90" width="320" height="52" rx="10"/><text class="diagram-title" x="220" y="109" text-anchor="middle" dominant-baseline="central">Recogniser</text><text class="diagram-sub" x="220" y="127" text-anchor="middle" dominant-baseline="central">sherpa-ncnn, Zipformer, 141 MB</text><path class="diagram-line" d="M220 142V158H110V174" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M220 158H330V174" marker-end="url(#figure-1-arrow)"/><rect class="diagram-engine" x="10" y="178" width="200" height="52" rx="10"/><text class="diagram-title" x="110" y="197" text-anchor="middle" dominant-baseline="central">Greedy search</text><text class="diagram-sub" x="110" y="215" text-anchor="middle" dominant-baseline="central">Text shown, message ends</text><rect class="diagram-engine" x="230" y="178" width="200" height="52" rx="10"/><text class="diagram-title" x="330" y="197" text-anchor="middle" dominant-baseline="central">Beam search, 4 paths</text><text class="diagram-sub" x="330" y="215" text-anchor="middle" dominant-baseline="central">Hypotheses with scores</text><path class="diagram-line" d="M110 230V262" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 230V262" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="10" y="266" width="420" height="52" rx="10"/><text class="diagram-title" x="220" y="285" text-anchor="middle" dominant-baseline="central">Clean-up and spelling</text><text class="diagram-sub" x="220" y="303" text-anchor="middle" dominant-baseline="central">Sentence case, VarCon British spelling</text><path class="diagram-line" d="M110 318V350" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 318V350" marker-end="url(#figure-1-arrow)"/><rect class="diagram-mark" x="10" y="354" width="200" height="52" rx="10"/><text class="diagram-title" x="110" y="373" text-anchor="middle" dominant-baseline="central">Rule 1: made-up word</text><text class="diagram-sub" x="110" y="391" text-anchor="middle" dominant-baseline="central">Not in SCOWL up to 60</text><rect class="diagram-mark" x="230" y="354" width="200" height="52" rx="10"/><text class="diagram-title" x="330" y="373" text-anchor="middle" dominant-baseline="central">Rule 2: disagreement</text><text class="diagram-sub" x="330" y="391" text-anchor="middle" dominant-baseline="central">Hypothesis within margin</text><path class="diagram-line" d="M110 406V438" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 406V438" marker-end="url(#figure-1-arrow)"/><rect class="diagram-mark" x="10" y="442" width="420" height="52" rx="10"/><text class="diagram-title" x="220" y="461" text-anchor="middle" dominant-baseline="central">Merge marks, suggest up to 3</text><text class="diagram-sub" x="220" y="479" text-anchor="middle" dominant-baseline="central">Beam alternatives, then sound-alikes</text><path class="diagram-line" d="M220 494V526" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="60" y="530" width="320" height="52" rx="10"/><text class="diagram-title" x="220" y="549" text-anchor="middle" dominant-baseline="central">Message on screen</text><text class="diagram-sub" x="220" y="567" text-anchor="middle" dominant-baseline="central">Wavy marks, tap for menu</text></svg><figcaption>Figure 1. The shipped pipeline. The two searches run side by side on the engine's output, and the two marking rules run side by side on theirs.</figcaption></figure>

Two safeguards were added after the problem described in Section 5.5. If the model's internal state ever contains a value that is not a finite number, the recogniser restarts with a fresh state. And a message is never shown or sent if one word in it contains a 1 to 4 character unit repeated 8 or more times.

## 3. Method

### 3.1 Corpora

**Read speech with noise (VCTK and DEMAND).** We chose 20 speakers from the Voice Cloning Toolkit (VCTK) corpus of the University of Edinburgh's Centre for Speech Technology Research, with English, Scottish, Irish, Northern Irish, Indian and Welsh accents: up to 4 per accent, 2 women and 2 men where the corpus allowed. VCTK has only 3 usable Indian-accented speakers (1 woman, 2 men) and 1 Welsh-accented speaker (a woman). Six sentences were drawn at random from each speaker. Three sentences were drawn twice for the same speaker, leaving 117 distinct recordings: 24 each for English and Scottish accents, 23 Northern Irish, 22 Irish, 18 Indian and 6 Welsh.

Each recording was used clean, and mixed with each of three recordings of background noise from DEMAND (the Diverse Environments Multichannel Acoustic Noise Database: café, street and train station) at signal-to-noise ratios of 10 dB and 5 dB. That gives 819 distinct clips, 47.5 minutes of audio. Earlier rounds used a set of 840 that counted the three repeated sentences twice.

**Conversational speech (EdAcc).** The Edinburgh International Accents of English Corpus (EdAcc, CC BY-SA 4.0) contains video-call conversations between friends. We used its test split: 9,228 segments, 16.4 hours, from 60 speakers in 30 conversations, with 24 accent labels covering first- and second-language English. Before running any experiment, we divided the 30 conversations into a development half and a held-out test half, balanced by accent family, with a fixed random seed: 15 conversations and 4,720 segments for development, 15 conversations and 4,508 segments for test. Every choice of method, prompt or parameter in Part II was made on development data only. The test half was used once, for the final result of each method.

### 3.2 Running the shipped app on a phone

All transcripts in Section 5 and in Part II come from the app's own code running on a OnePlus 13 (Snapdragon 8 Elite). An instrumented test feeds each clip through the same recogniser, spelling conversion and marking code the app uses, in 100 ms chunks followed by 3 seconds of silence, with a fresh recogniser for each clip. For every message it records the text shown, every beam hypothesis with its score, the marks and suggestions at each level, and timings and memory. The phone was charging with the screen on, and its battery temperature was logged.

### 3.3 Scoring

Reference and transcript are normalised the same way before scoring: lower case, punctuation and corpus annotation tags removed, filler words removed, contractions expanded, and spellings mapped to British forms. **Word error rate (WER)** is the number of substituted, deleted and inserted words divided by the number of reference words.

Not every error matters equally. Our readers are deaf people having everyday conversations, and no speech model can be expected to spell an unfamiliar surname. So each reference word is put into one of three classes using SCOWL's frequency levels: **everyday** (level 50 or below), **rare** (levels 55 to 95, or listed only as a proper name), and **unlisted**. The primary measure in Part II is **everyday WER**: errors on everyday reference words, plus all inserted words, divided by the number of everyday reference words. A correction method that only learns to spell rare names cannot improve it; one that breaks common words is penalised by it.

### 3.4 Statistics

Clips from the same speaker or conversation are not independent, so every interval is a 95% cluster bootstrap: 10,000 resamples of whole speakers (VCTK) or whole conversations (EdAcc), with a fixed seed. Paired comparisons also report how many clips got better and worse, with an exact two-sided sign test. Where several methods are compared on the test set, p-values are adjusted with the Holm method.

## 4. Choosing an engine and model

This section summarises three earlier rounds of measurement. Their figures are recomputed from the raw results recorded at the time, scored with the normaliser used then, which differs slightly from the one in Section 3.3.

### 4.1 Round one: three engines

The first round compared sherpa-ncnn with two models trained only on LibriSpeech audiobooks (one of 20 million parameters, the other full-size), Vosk from Alpha Cephei with its small and large English models, and Android's built-in recogniser for reference. It ran on an Android emulator, using the clean clips and the café clips at 5 dB from the 840-clip set: 120 each.

<div class="table-scroll" role="region" aria-label="Word error rate in the first round" tabindex="0">

| Engine | Clean speech | Café noise, 5 dB |
|---|---|---|
| Android built-in, UK English | 4.3% | 9.3% |
| sherpa-ncnn, full LibriSpeech model | 6.9% | 11.9% |
| sherpa-ncnn, 20M LibriSpeech model | 7.1% | 14.5% |
| Vosk small | 6.8% | 19.2% |
| Vosk large | 5.9% | not measured |

</div>

Google's recogniser was ahead. In café noise it made 22% fewer errors than the best open engine. sherpa-ncnn was chosen as the engine because it was the most accurate open engine measured in café noise, and because it shares the ncnn library the app already ships. Neither LibriSpeech model was good enough, and both had been trained only on audiobooks read mostly by American speakers.

### 4.2 Round two: a better model

k2-fsa publishes a model of the same size trained on LibriSpeech **and** GigaSpeech, about 10,000 hours of audiobooks, podcasts and YouTube according to its model card: far more varied speech, with far more background noise. We measured it on the phone with the same clips.

<div class="table-scroll" role="region" aria-label="Word error rate on a phone in the second round" tabindex="0">

| Engine | Clean speech | Café noise, 5 dB |
|---|---|---|
| **sherpa-ncnn, LibriSpeech and GigaSpeech model** | **4.2%** | **6.8%** |
| Android built-in, UK English | 4.1% | 9.6% |
| sherpa-ncnn, 20M LibriSpeech model | 7.1% | 14.1% |
| Vosk small | 6.8% | 19.3% |

</div>

On the 117 distinct clean recordings, the new model and Google's recogniser made 38 and 36 errors in 934 words: a tie (difference +0.2 points, 95% interval −1.1 to +1.5). In café noise they made 64 and 89 errors, 28% fewer for the open model (difference −2.7 points, 95% interval −5.2 to −0.1). That interval only just excludes zero, and the clips it did better on (29) against those it did worse on (16) are not conclusive on their own (sign test p = 0.07). The fair summary is that the open model was as accurate as Google's on clean speech, and probably more accurate in café noise.

It processed a second of speech in about a tenth of a second on that phone, and the first words of a message appeared a median of 1.13 seconds after speech began.

The model files total 141 MB, against an app that was then under 20 MB to download. We tried to shrink the model with ncnn's int8 quantisation. The smallest part, the joiner, converted and worked, but the converted encoder never loaded: sherpa-ncnn uses custom layer types that ncnn's model tools do not recognise. We kept no logs of these attempts, so this is reported as an observation only. We chose to ship the full model inside the app, rather than download it on first use, which would have needed a network permission and a server, or ship the smaller and much less accurate model. We regenerated the model files ourselves from k2-fsa's original checkpoint with icefall's published export script. The decoder and joiner came out byte-identical to the published files; the encoder differed in 9,081 bytes, and five test clips gave the same text.

### 4.3 Round three: newer models

Newer English streaming models run on sherpa-onnx, which needs Microsoft's ONNX Runtime. Microsoft is a BDS target, so we had ruled them out without measuring. We measured them on a laptop to know what we were giving up.

<div class="table-scroll" role="region" aria-label="Word error rate of newer models" tabindex="0">

| Model | Clean | Café, 5 dB | All six noisy conditions | Size |
|---|---|---|---|---|
| Shipped model on sherpa-ncnn | 4.1% | 6.8% | 5.0% | 141 MB |
| The same model on sherpa-onnx, int8 | 4.1% | 6.9% | 5.2% | 190 MB |
| A newer k2-fsa model, audiobooks only, int8 | 6.7% | 13.6% | 10.5% | 72 MB |
| Kroko, from Banafo | 3.7% | 5.7% | 4.4% | 71 MB |
| NVIDIA NeMo FastConformer, 480 ms | 2.0% | 6.6% | 4.0% | 137 MB |
| NVIDIA NeMo FastConformer, 80 ms | 3.1% | 9.4% | 5.9% | 137 MB |
| NVIDIA Nemotron 0.6B | 2.1% | 3.9% | 2.8% | 662 MB |

</div>

All rows used 2.0 seconds of silence after each clip, except Nemotron, which was measured only with 0.5 seconds.

- Moving the same model to sherpa-onnx gained nothing, and its int8 files were larger than ours.
- Kroko was more accurate than the shipped model in every column and half the size, but showed the first words of a message a median of 1.90 seconds after speech began, against 1.13 seconds. Its licence was also unsettled.
- Nemotron was the most accurate by a clear margin, but 662 MB. NeMo at 480 ms was ahead on clean speech (2.0% against 4.1%) and across all noise (4.0% against 5.0%), and level in café noise. NeMo at 80 ms was worse than the shipped model in noise. VCTK is part of Nemotron's training data, so its figures may be flattered.
- NVIDIA is not on the BDS lists. The American Friends Service Committee lists it as a supplier to the Israeli military, and we decided the gain did not justify that.

No change was made.

## 5. The shipped system on a phone

### 5.1 Accuracy

On the 819 read-speech clips, every reference word falls in the everyday class, so everyday WER and WER are the same.

<div class="table-scroll" role="region" aria-label="Word error rate of the shipped system on read speech" tabindex="0">

| Condition | Word error rate (95% interval) |
|---|---|
| Clean | 3.6% (2.6% to 4.7%) |
| Café, 10 dB | 4.1% (2.8% to 5.5%) |
| Café, 5 dB | 6.0% (4.5% to 7.6%) |
| Station, 10 dB | 4.1% (2.8% to 5.4%) |
| Station, 5 dB | 4.6% (3.3% to 6.0%) |
| Street, 10 dB | 4.9% (3.3% to 6.9%) |
| Street, 5 dB | 3.7% (2.6% to 4.9%) |
| **All 819 clips** | **4.4% (3.4% to 5.5%)** |

</div>

Each condition has 117 clips and 934 words, so differences of a point or two between conditions are within the intervals. One in four clips (24.9%) had at least one error.

Conversation is much harder. On the 4,508 held-out EdAcc segments (81,852 reference words), the WER is 25.1% (95% interval 19.9% to 30.1%) and the everyday WER is 24.7%. Only 426 reference words (0.5%) are rare and 294 (0.4%) unlisted, so names and unusual words are a very small part of the error. The errors are mostly common words in fast, overlapping, informal speech. By accent family, over all segments measured from both halves, the everyday WER ranges from 16.7% for South Asian speakers to 31.5% for African speakers, but with 2 to 17 conversations per family the intervals overlap widely and these figures should not be read as a ranking.

The figure in our earlier tests (5.4%) was scored with a simpler normaliser that did not map American spellings to British or expand contractions. Scored the same way, the transcripts from before and after the change described in Section 5.5 have the same error rate (4.45% and 4.44%), and 798 of the 819 are identical.

### 5.2 Greedy or beam search for the text?

The app shows greedy search's text. On the read speech, beam search's own first choice would be worse: 5.3% against 4.4%, with 71 clips worse and 13 better (sign test p < 0.001). On the held-out conversation the two are level: 25.0% against 24.7% everyday WER, interval of the difference −0.0 to +0.8 points. Greedy search stays. (sherpa-ncnn orders hypotheses by score per word piece, so its first choice is not always the hypothesis with the highest total score, which Part II, Section 5.4 uses.)

### 5.3 Speed and memory

On the read speech, the engine processed a second of audio in 0.116 seconds on average (95th percentile 0.132), and the slowest 100 ms chunk took 57 ms. A message appeared a median of 2.27 seconds after the audio ended, which is the 2.0 second pause rule plus processing. The app's memory (proportional set size, in MB of 10⁶ bytes) peaked at 362 MB, and loading the model took a median of 0.78 seconds.

The conversational run was slower: 0.149 seconds per second of audio on average (95th percentile 0.184), slowest chunk 90 ms, memory 422 MB and model load 1.5 seconds. That run lasted nearly five hours with the phone charging, so some of the difference may be heat; we did not separate the two.

### 5.4 Messages that never appear

In 952 of the 4,508 conversational segments, no message appeared. Most were very short: a median of 0.28 seconds of audio, and 659 of them had no words or one word in the reference. They hold 2.9% of the reference words. Our test starts a fresh recogniser for every segment, and a fresh recogniser is known to miss the start of speech (Section 5.5), whereas the app keeps one recogniser running for the whole conversation. So this figure probably overstates what happens in use, but we have not measured by how much.

### 5.5 A long-running failure, and its fix

Early in real use, a screen filled with "dedededede", about 550 characters, after voice typing was left on while nobody was speaking. It never happened on a laptop. On the phone we reproduced it by feeding all 819 read-speech clips, one after another, through a single recogniser, like one long conversation: 47.5 minutes of speech with 3 seconds of silence after each clip. It failed 991 seconds in, during café noise, and every one of the remaining 667 clips then produced only "dededede".

The model carries a memory, its encoder state, from each chunk to the next, and the app keeps one recogniser for as long as voice typing is on. On phones, ncnn stores numbers in 16-bit half precision by default, which cannot hold a value above 65,504. One value in that state grew past it, became infinite and then not a number, and everything that depended on it was garbage from then on. ncnn uses 32-bit numbers on a laptop, which is why it never appeared there.

<div class="table-scroll" role="region" aria-label="Fixes for the long-running failure" tabindex="0">

| Option | Fails? | Cost on the phone |
|---|---|---|
| Half precision, as shipped then | Yes, at 991 seconds, permanently | |
| Half-precision storage, 32-bit arithmetic | Yes, at the same point | |
| 32-bit throughout | No | 126 s against 83 s for 785 s of audio, about 1.5 times as long |
| Fresh state after every message | No | Drops the first words of the next message ("I am a lucky man" became "A lucky man") |
| bfloat16 storage | No | 55 s against 51 s for 394 s of audio, about 8% longer |

</div>

The second row showed that the problem is in how numbers are stored, not how they are added. bfloat16 is a 16-bit format with the same range as 32-bit numbers, so the state cannot overflow. We chose it. As safety nets, the recogniser now starts afresh if its state ever stops being finite, and a message with a short unit repeated 8 or more times inside a word is never shown or sent. A device test now feeds all 819 clips through one recogniser and fails if messages stop coming.

### 5.6 An older phone

On a Pixel 6a, an upper mid-range phone from 2022, the engine processed a second of audio in 0.178 seconds with greedy search alone and 0.185 seconds with beam search alongside it, against 0.100 and 0.121 on the OnePlus 13: about 1.5 to 1.8 times as long, and still more than five times faster than speech. That was measured before the bfloat16 change. Cheaper phones are unmeasured.

## 6. Limitations

- **One phone, one session per corpus.** Speed was measured on a OnePlus 13 while charging, and the long conversational run was slower than the read-speech run for reasons we did not separate.
- **A fresh recogniser for each clip.** The app keeps one recogniser running, so short utterances may do better in use than here (Section 5.4).
- **Recorded noise, not real places.** The noisy read speech is clean speech mixed with recorded noise. EdAcc is real conversation, but over video calls, not at a counter.
- **Accents.** VCTK gives 1 to 4 speakers per accent, and EdAcc 2 to 17 conversations per accent family, so per-accent results are indicative only.

## 7. Conclusion

An open speech model running entirely on the phone transcribes read British, Irish and Indian English at a word error rate of 4.4%, as accurately as Google's recogniser on clean speech and probably more accurately in café noise. Conversation between friends is much harder, at about 25%, and almost all of that error is in everyday words, not names. [Part II](/help/articles/squiggle-whack-a-mole/) continues with marking and correction, and a further part will report training a conversational model of our own once that work has results.

## Thanks

Transcribe stands on other people's open work: k2-fsa's sherpa-ncnn and icefall, Tencent's ncnn, the LibriSpeech and GigaSpeech datasets, VCTK and DEMAND, SCOWL and VarCon by Kevin Atkinson, and the Edinburgh International Accents of English Corpus (CC BY-SA 4.0). Thank you to everyone who builds and shares them.

## Data and code

The test harness, scripts and raw results are in Deaftly's source repository, so every figure here can be recomputed.
