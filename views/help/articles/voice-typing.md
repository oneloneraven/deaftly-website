---
title: "Developing Deaftly: the research and development behind Transcribe"
description: "How Deaftly's on-device transcription was built and tested: choosing a speech engine and model, marking words it may have misheard, and whether a very small language model can correct it."
author: "Nix Crabtree, Founder"
---

# On-device speech transcription for deaf and hearing conversation: development and evaluation of Deaftly's Transcribe

## Abstract

Deaftly is an Android app that helps deaf people communicate quickly with hearing people through text. Its Transcribe feature turns a hearing person's speech into text on the phone, with no audio leaving the device. This paper describes how the speech engine and model were chosen, how the app marks words it may have misheard, and a re-evaluation of the shipped system on a phone with two corpora: 819 clips of read British, Irish and Indian English speech with added café, street and station noise, and 9,228 segments of conversational speech in 24 accents of English from video calls. It then reports a structured experiment on whether a language model of 150 MB or less, given the right prompt, context and parameters, can correct the transcription. On the read speech, the shipped system's word error rate is 4.4% (95% interval 3.4% to 5.5%). On the held-out half of the conversational speech it is 25.1%; only 0.5% of those reference words are rare words or names. At the default level, marking catches 27% of misheard words in read speech and 29% in conversation, while marking 1.7% and 2.2% of correct words. Of five ways of using a small language model, only rescoring the engine's alternative hypotheses improved accuracy. SmolLM2-135M-Instruct reduced errors on everyday words by 2.5% on held-out conversation and by 18% on read speech, but turned about 1% of correct messages into wrong ones and needed 212 MB of memory, so it does not meet the bar we set before testing. Allowing it to change only words the app already marks brought the harm within our limit but halved the gain. Asking a model to choose between hypotheses, or to rewrite the message, made transcripts worse in every one of 40 configurations.

Earlier versions of this article reported several figures that could not be reproduced from the recorded data, or that overstated what the data showed. Section 9 lists each correction.

## 1. Introduction

Deaftly's first communication feature was **side by side** chat: two people share one phone and take turns to type. G, a deaf collaborator on the project, asked for transcription as well. In their experience, hearing people are far more conversational when they can just speak. If a hearing person's speech appears as text on their side of the chat, and the deaf person replies by typing on theirs, a conversation can flow without switching between a transcription app and a notes app.

Two constraints were set before any code was written:

- **Speech is turned into text on the phone.** Deaftly does not transfer or store private data, such as a recording of someone's voice, off the device without a good reason and clear, informed consent.
- **Every supplier is screened.** One Lone Raven screens the providers and publishers of the technology it uses, as described in our [ethics statement](/ethics/).

The second constraint ruled out Android's built-in recogniser, which on most phones is Google's. Google is a target of the [BDS movement](https://bdsmovement.net/no-tech-oppression-apartheid-or-genocide), and the recogniser is a closed process with its own network access. It was still measured, as the reference to beat.

This paper covers three questions:

1. Which open speech engine and model, small enough to ship inside an app, is accurate and fast enough on a phone? (Sections 4 and 5)
2. Can the app tell the reader which words it may have misheard, and offer likely alternatives? (Sections 6 and 7)
3. Can a very small language model, 150 MB or less, correct the transcription? (Section 8)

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

Two safeguards were added after the problem described in Section 5.5. If the model's internal state ever contains a value that is not a finite number, the recogniser restarts with a fresh state. And a message is never shown or sent if one word in it contains a 1 to 4 character unit repeated 8 or more times.

## 3. Method

### 3.1 Corpora

**Read speech with noise (VCTK and DEMAND).** We chose 20 speakers from the Voice Cloning Toolkit (VCTK) corpus of the University of Edinburgh's Centre for Speech Technology Research, with English, Scottish, Irish, Northern Irish, Indian and Welsh accents: up to 4 per accent, 2 women and 2 men where the corpus allowed. VCTK has only 3 usable Indian-accented speakers (1 woman, 2 men) and 1 Welsh-accented speaker (a woman). Six sentences were drawn at random from each speaker. Three sentences were drawn twice for the same speaker, leaving 117 distinct recordings: 24 each for English and Scottish accents, 23 Northern Irish, 22 Irish, 18 Indian and 6 Welsh.

Each recording was used clean, and mixed with each of three recordings of background noise from DEMAND (the Diverse Environments Multichannel Acoustic Noise Database: café, street and train station) at signal-to-noise ratios of 10 dB and 5 dB. That gives 819 distinct clips, 47.5 minutes of audio. Earlier rounds used a set of 840 that counted the three repeated sentences twice.

**Conversational speech (EdAcc).** The Edinburgh International Accents of English Corpus (EdAcc, CC BY-SA 4.0) contains video-call conversations between friends. We used its test split: 9,228 segments, 16.4 hours, from 60 speakers in 30 conversations, with 24 accent labels covering first- and second-language English. Before running any experiment, we divided the 30 conversations into a development half and a held-out test half, balanced by accent family, with a fixed random seed: 15 conversations and 4,720 segments for development, 15 conversations and 4,508 segments for test. Every choice of method, prompt or parameter in Section 8 was made on development data only. The test half was used once, for the final result of each method.

### 3.2 Running the shipped app on a phone

All transcripts in Sections 5 to 8 come from the app's own code running on a OnePlus 13 (Snapdragon 8 Elite). An instrumented test feeds each clip through the same recogniser, spelling conversion and marking code the app uses, in 100 ms chunks followed by 3 seconds of silence, with a fresh recogniser for each clip. For every message it records the text shown, every beam hypothesis with its score, the marks and suggestions at each level, and timings and memory. The phone was charging with the screen on, and its battery temperature was logged. The language model experiments in Section 8 then worked on those phone transcripts on a laptop; their speed and memory were measured separately on the same phone (Section 8.5).

### 3.3 Scoring

Reference and transcript are normalised the same way before scoring: lower case, punctuation and corpus annotation tags removed, filler words removed, contractions expanded, and spellings mapped to British forms. **Word error rate (WER)** is the number of substituted, deleted and inserted words divided by the number of reference words.

Not every error matters equally. Our readers are deaf people having everyday conversations, and no speech model can be expected to spell an unfamiliar surname. So each reference word is put into one of three classes using SCOWL's frequency levels: **everyday** (level 50 or below), **rare** (levels 55 to 95, or listed only as a proper name), and **unlisted**. The primary measure for Section 8 is **everyday WER**: errors on everyday reference words, plus all inserted words, divided by the number of everyday reference words. A correction method that only learns to spell rare names cannot improve it; one that breaks common words is penalised by it.

### 3.4 Statistics

Clips from the same speaker or conversation are not independent, so every interval is a 95% cluster bootstrap: 10,000 resamples of whole speakers (VCTK) or whole conversations (EdAcc), with a fixed seed. Paired comparisons also report how many clips got better and worse, with an exact two-sided sign test. Where several methods are compared on the test set, p-values are adjusted with the Holm method.

For a correction method we also report the **harm rate**, the share of messages that were exactly right before and are wrong after, and the **fix rate**, the share that were wrong before and exactly right after. A method that fixes two messages and breaks one is not acceptable to a reader who cannot check the audio.

### 3.5 Decision rules

These were written down before the experiments in Section 8 began. A correction method is worth building only if, on the held-out test data, it:

- reduces everyday WER by at least 5% of its value, with the 95% interval of the difference entirely below zero;
- harms at most 0.5% of messages;
- adds at most 300 ms per message at the 95th percentile on the phone, uses a model file of 150 MB or less, and adds at most 200 MB of memory.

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

The figures in earlier versions of this article (4.9% on these clips) and in our earlier tests (5.4%) were scored with a simpler normaliser that did not map American spellings to British or expand contractions. Scored the same way, the transcripts from before and after the change described in Section 5.5 have the same error rate (4.45% and 4.44%), and 798 of the 819 are identical.

### 5.2 Greedy or beam search for the text?

The app shows greedy search's text. On the read speech, beam search's own first choice would be worse: 5.3% against 4.4%, with 71 clips worse and 13 better (sign test p < 0.001). On the held-out conversation the two are level: 25.0% against 24.7% everyday WER, interval of the difference −0.0 to +0.8 points. Greedy search stays. (sherpa-ncnn orders hypotheses by score per word piece, so its first choice is not always the hypothesis with the highest total score, which Section 8.4 uses.)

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

## 6. Marking words that may be wrong

### 6.1 Why

During real use, voice typing turned "book" into "bouque". A hearing reader can sound that out. G pointed out that a deaf reader often cannot, and that a familiar wrong word, like "boat", is easier to work out from context than an invented one. Nothing on screen told the reader which words to doubt.

### 6.2 How marking was designed

**Disagreement between hypotheses.** Beam search keeps several hypotheses with scores. If one scoring close to the best has a different word in some position, that word is worth checking. The closeness threshold, a difference in log-probability, trades errors caught against correct words marked.

**Words that are not words.** A word the engine invents is not in a dictionary, so the app checks each word against SCOWL, a long-standing open English word list by Kevin Atkinson that also grades how common each word is.

**Two decoders.** With beam search writing the text, the engine often failed to end a message: in 40 of the 819 read-speech clips no message appeared even after 3 seconds of silence, against 1 with greedy search, and many messages gained a word nobody said. We traced this to how sherpa-ncnn's beam search merges hypotheses and ranks them in silence. Rather than patch the engine, the app runs the model once and feeds its output to both decoders: greedy search writes the text and ends messages, and beam search only supplies alternatives. On the 819 clips every message was identical to greedy search alone, and processing a second of audio went from 0.100 to 0.121 seconds.

**Spelling.** The model writes American spellings, so the app converts them using VarCon, a companion list to SCOWL. Only spelling changes, never vocabulary, and a word changes only if every entry for it agrees, so pairs that depend on meaning, like check and cheque, are left as heard.

### 6.3 How well marking works

<div class="table-scroll" role="region" aria-label="Marking performance" tabindex="0">

| Level | Read speech: errors marked | Read speech: correct words marked | Conversation: errors marked | Conversation: correct words marked | Conversation: marks that are errors |
|---|---|---|---|---|---|
| Made-up words | 8.2% | 0.0% | 7.8% | 0.2% | 85% |
| Very similar sounds (default) | 26.7% | 1.7% | 28.5% | 2.2% | 72% |
| Similar sounds | 39.5% | 3.4% | 31.4% | 2.7% | 69% |

</div>

Read speech is the 819 clips; conversation is the 4,508 held-out segments. "Errors marked" is the share of wrong words in the transcript that carry a mark.

On read speech few words are wrong, so most marks fall on correct words (37% of marks at the default level are on errors). In conversation, where a quarter of words are wrong, about 7 in 10 marks are on real errors. Unknown-word marking is the most precise and catches the fewest errors: most errors are real words in the wrong place.

Marking runs once a message ends. It took a median of 3.6 ms per message in conversation, but 1.2 seconds at the 95th percentile and 3.9 seconds at worst, on long messages. That delay is long enough to notice and is not yet fixed.

The word list also caused avoidable marks. It omits SCOWL's abbreviations, so "TV", "UK", "maths" and "covid" are marked as unknown. Proper nouns are shown in lower case ("london"), and contraction variants such as "I had" against "I'd" count as disagreement.

### 6.4 An idea we dropped

Marking cannot see a real word that replaced a phrase, such as "I need to book a table" heard as "Anita book a table". We tested an idea to find rare words that sound like a sequence of two or three common words, using the CMU Pronouncing Dictionary, and to rank the candidate phrases with a word-sequence language model published with LibriSpeech.

Finding the phrases worked: for "anita" it found "I need a" and "I need to". But the phrase error is rare. On the EdAcc transcripts there were 1,931 errors on rare words, of which 49 were a phrase heard as one word, and between 20 and 23 remain once contractions and compound words are set aside, depending on how those are counted: about 1 in every 6,500 to 7,500 reference words. The most generous setting offered the right phrase 17 times while marking 2,146 correct words. We dropped it.

## 7. Suggestions for marked words

Tapping a marked word shows up to three alternatives. On read speech, the first suggestion was the right word for 27 of the 50 marked words that were substituted for a single other word, and when it was not first, it was not offered at all. In conversation the right word was first for 13.7% of such marked words and in the top three for 15.7%. The app's full candidate list, up to 20 words deep, contains the right word for only 18% of them (on development data), so better ordering could gain at most about 2 points; Section 8 tests that.

## 8. Can a very small language model correct the transcription?

A language model predicts how likely a sequence of words is. A transcript that reads oddly to a language model may be wrong, and of several hypotheses, the one it finds most likely may be right. Earlier, informal tests of four models from 386 MB to 1.8 GB had found that they mostly made things worse, but those tests had flaws: no stop sequence, no worked examples, no context, a single prompt, and 15 messages. This section reports a structured re-test, limited to models of 150 MB or less, which could ship inside the app.

### 8.1 Models

<div class="table-scroll" role="region" aria-label="Language models tested" tabindex="0">

| Model | Parameters | File | Used for |
|---|---|---|---|
| SmolLM2-135M, 8-bit | 135 M | 145 MB | Scoring |
| SmolLM2-135M-Instruct, 8-bit | 135 M | 145 MB | Scoring and prompting |
| SmolLM2-135M-Instruct, 4-bit | 135 M | 105 MB | Scoring and prompting |
| SmolLM-135M-Instruct, 8-bit | 135 M | 145 MB | Scoring and prompting |
| Pythia-160M (deduplicated), 6-bit | 162 M | 135 MB | Scoring |
| Pythia-70M (deduplicated), 8-bit | 70 M | 77 MB | Scoring |
| Minueza-32M-Base, 16-bit | 33 M | 66 MB | Scoring |
| Minueza-32M-Chat, 16-bit | 33 M | 66 MB | Scoring and prompting |
| Monad, 8-bit | 57 M | 61 MB | Scoring |

</div>

As a reference without any neural network, we also used a pruned three-word (trigram) language model published with LibriSpeech. All neural models ran with llama.cpp. We checked that our scoring code reproduces each model's own probabilities to within 0.00002 per word piece.

### 8.2 Five approaches

- **A, rescoring.** Each of the engine's hypotheses gets a combined score: the engine's own score, plus λ times the language model's log-probability for the whole message, plus β per word. The highest wins. Optionally, the language model sees the previous message (its last 60 words) as context. No text is generated, so the model cannot invent anything.
- **B, reordering suggestions.** For a marked word, each candidate from the app's own list is put into the sentence and the language model scores the result.
- **C, choosing.** An instruction-tuned model is shown the message and its distinct alternatives as numbered options, and a grammar allows it to answer only with an option number.
- **D, rewriting.** An instruction-tuned model is asked to write the corrected message, with 0, 3 or 8 worked examples from development data, with and without context. Optionally, a guard keeps the original if the rewrite changes more than 1, 2 or 3 words.
- **E, marking by surprise.** A word is marked when the language model finds it very unlikely, alone or added to the default marking.

All tuning used EdAcc development data: 1,000 segments for A, B and E, and 400 of those for C and D. An approach went to the held-out test data only if it improved on development data.

### 8.3 Results on development data

**C and D made things worse in every configuration.** Across the four instruction-tuned models, ten prompt variants and the guards, none reduced everyday WER. SmolLM-135M and Minueza nearly always chose option 1, which is the shown text, so changed almost nothing. SmolLM2-135M-Instruct chose differently and was worse: everyday WER rose by 3% to 7%, and 3% to 6.5% of correct messages were made wrong. Rewriting without a guard multiplied the error rate by two to three and a half for SmolLM2 and by four to six for the others: the models copied the worked examples, repeated phrases, and added or dropped words. With a guard of one word, rewriting changed so little that it did almost nothing, and where it changed anything it made more messages worse than better.

**E did not beat existing marking.** At every threshold, surprise alone or added to the default level was dominated by the existing "similar sounds" level, which marks 32% of errors with 69% of its marks on errors.

**B had almost nothing to work with.** The right word was anywhere in the app's 20 candidates for only 18% of marked words, against 16% already in the top three. No model's ordering improved on the app's own.

**A improved accuracy.** With context, the best settings for SmolLM2-135M and SmolLM2-135M-Instruct were λ = 0.5 and β = 0, reducing everyday WER on the 1,000 development segments from 26.2% to 25.1%. Those two went to the test data, with the trigram model as a reference. We also tried a confidence gate that keeps the shown text unless a hypothesis beats it by a margin; it reduced the gain to under 1%, because the shown text was one of the beam's hypotheses for only 594 of 969 messages.

### 8.4 Held-out results for rescoring

<div class="table-scroll" role="region" aria-label="Rescoring on held-out data" tabindex="0">

| | Conversation, held out: everyday WER | Change (95% interval) | Messages harmed | Read speech: WER | Change (95% interval) | Messages harmed |
|---|---|---|---|---|---|---|
| As shipped | 24.7% | | | 4.4% | | |
| Highest engine score, no language model | 24.6% | −0.2% (−1.3% to +1.3%) | 2.3% | 5.0% | +12% (+1% to +25%) | 6.0% |
| Trigram, λ = 0.3 | 24.3% | −1.7% (−2.5% to −0.9%) | 1.0% | 4.4% | −1% (−11% to +9%) | 2.2% |
| SmolLM2-135M, λ = 0.5 | 24.1% | −2.3% (−3.1% to −1.4%) | 1.1% | 3.8% | −15% (−26% to −5%) | 1.1% |
| SmolLM2-135M-Instruct, λ = 0.5 | 24.1% | −2.5% (−3.2% to −1.5%) | 1.1% | 3.7% | −18% (−29% to −7%) | 0.9% |

</div>

Changes are relative to the shipped text, with conversation-clustered (EdAcc) or speaker-clustered (VCTK) intervals. The held-out conversation has 4,508 segments and the read speech 819 clips.

- **The language model does the work, not the beam.** On held-out conversation, taking the hypothesis with the highest engine score, without a language model, changes nothing, and on read speech it is worse. Adding SmolLM2 improves on it by 0.5 points in conversation (631 segments better, 228 worse) and 1.3 points on read speech.
- **SmolLM2 beats the trigram reference**, by 0.15 to 0.18 points in conversation and 0.6 to 0.7 points on read speech, all with intervals excluding zero.
- **The gains are real but small in conversation.** Against the shipped text, SmolLM2-135M-Instruct made 790 segments better and 548 worse (Holm-adjusted p < 0.001).
- **It breaks correct messages.** About 1 in 100 messages that were exactly right became wrong, against our limit of 1 in 200.

### 8.5 Speed and memory on the phone

We built llama.cpp for the phone and measured how fast SmolLM2-135M-Instruct reads text, which is all rescoring needs. Rescoring a message means reading the context and each distinct hypothesis: a median of 57 word pieces, and 219 at the 95th percentile.

<div class="table-scroll" role="region" aria-label="Language model speed on the phone" tabindex="0">

| SmolLM2-135M-Instruct on the OnePlus 13, 2 threads | 8-bit | 4-bit |
|---|---|---|
| Word pieces per second, reading 256 | about 1,420 | about 330 |
| Time for 256 word pieces | about 0.18 s | about 0.77 s |
| Peak memory | 212 MB | not measured |

</div>

The 4-bit file is smaller but four times slower on this phone. The 8-bit model would add about 0.18 seconds to a long message, within our 0.3 second limit, but 212 MB of memory, over our 200 MB limit, on top of the 362 to 422 MB the app already uses while transcribing.

### 8.6 Reducing harm

A follow-up experiment tested whether rescoring could be made to harm fewer messages. We fixed the variants, the way a setting would be chosen on the development data, and the decision rules before scoring any of them:

- **Margin:** replace the shown text only if the best hypothesis beats it by more than a set amount.
- **Marked words only:** replace the shown text only if every word that changes lies inside a word or phrase the app already marks, at the default level or the broader one.
- **Suggestion order:** never change the text; instead, use the model to order the alternatives offered when a marked word is tapped.

For each of the first two, we chose the setting with the lowest error rate whose harm on the development data was at most 0.5%, then ran it once on the held-out data.

<div class="table-scroll" role="region" aria-label="Rescoring variants on held-out conversation" tabindex="0">

| SmolLM2-135M-Instruct, 8-bit | Everyday WER | Change (95% interval) | Messages made wrong |
|---|---|---|---|
| Shipped | 24.68% | | |
| Rescoring, no restriction (Section 8.4) | 24.07% | −2.5% (−3.2% to −1.5%) | 1.13% |
| With a margin | 24.66% | −0.1% (−0.3% to +0.1%) | 0.58% |
| Only inside marks, default level | 24.35% | −1.3% (−1.8% to −0.8%) | 0.38% |
| Only inside marks, broader level | 24.34% | −1.4% (−1.8% to −0.8%) | 0.51% |

</div>

Restricting changes to marked words brings harm within our limit at the default level, but halves the gain, to 1.3%. The margin removes nearly all of the gain. The 4-bit model gave the same results to within 0.1 points. Ordering the alternatives by the model made things worse: tapping the first alternative fixed the message for 22.0% of marks, against 25.3% with the app's own order (interval of the difference −4.0 to −2.2 points, 3,303 marks).

### 8.7 Verdict

A very small language model can improve the transcription, but only by scoring the engine's own hypotheses, never by generating text. On held-out conversation the gain is 2.5% of everyday errors, half of our 5% threshold, and it breaks twice as many correct messages as we would accept. Restricting it to words the app already marks brings the harm within our limit, but the gain falls to 1.3%. On read speech the gain is larger, but read speech is not what Transcribe is for. We are not adding it.

## 9. Corrections to earlier versions

<div class="table-scroll" role="region" aria-label="Corrections" tabindex="0">

| Earlier claim | Correction |
|---|---|
| The EdAcc test split has 138,728 words | That counted the words the engine wrote, not the words spoken. The reference transcripts have 149,882 words after normalisation. |
| A phrase heard as one rare word happens about 1 in 7,000 words, 20 times | It happened 20 to 23 times, depending on how contractions are counted: 1 in about 6,500 to 7,500 reference words. |
| The long-stream test feeds 88 minutes of speech | 47.5 minutes of speech, plus 3 seconds of silence after each clip: 88 minutes of audio. |
| The open model made about 30% fewer errors than Google's in café noise | 28% fewer, on one condition of 117 clips; the 95% interval of the difference is −5.2 to −0.1 points and the sign test is not significant (p = 0.07). |
| NVIDIA's models were the most accurate | Nemotron was. NeMo at 480 ms was level in café noise, NeMo at 80 ms was worse than ours in noise, and Kroko beat ours in every column. |
| First-round models were around 45 MB and 150 MB | The full model's files are 141 MB; the 20M model's download is 39 MB. |
| A working int8 conversion would have made the model about 84 MB | Not supported by any record we kept; removed. |
| The app grows from 15 MB to 147 MB | Our records give 15 MB and 17 MB for the earlier app; the model files are 141 MB. |
| Our own speech: the word list and disagreement marked 7 of the 8 errors | Not reproducible: the recordings give 11 error spans, of which the default level marks 6. Too small a sample to report; replaced with corpus results. |
| Suggestion rankings for "bouque", "gimmo", "cott" and "petul" | Not reproducible with the final code; removed. |
| On the Pixel 6a, a second of speech took about 0.19 s against 0.12 to 0.17 s on the flagship, up to 1.5 times as long | 0.178 to 0.185 s against 0.100 to 0.121 s: 1.5 to 1.8 times as long. |
| The word error rate on the 819 clips is 4.9% | 4.4% with the scoring in Section 3.3; the difference is scoring, not the engine. |
| The safety net never shows or sends a repeated word | It drops the whole message. |

</div>

## 10. Limitations

- **One phone, one session per corpus.** Speed was measured on a OnePlus 13 while charging, and the long conversational run was slower than the read-speech run for reasons we did not separate.
- **A fresh recogniser for each clip.** The app keeps one recogniser running, so short utterances may do better in use than here (Section 5.4).
- **Recorded noise, not real places.** The noisy read speech is clean speech mixed with recorded noise. EdAcc is real conversation, but over video calls, not at a counter.
- **Accents.** VCTK gives 1 to 4 speakers per accent, and EdAcc 2 to 17 conversations per accent family, so per-accent results are indicative only.
- **Language models on a laptop.** The accuracy of the language models was measured on a laptop using the phone's transcripts, and only speed and memory on the phone; a phone build would need its own check.
- **Settings tuned on one development set.** All language model settings were tuned on 1,000 development segments. Results on those segments are optimistic; the held-out results in Section 8.4 are not.

## 11. Conclusion

An open speech model running entirely on the phone transcribes read British, Irish and Indian English at a word error rate of 4.4%, as accurately as Google's recogniser on clean speech and probably more accurately in café noise. Conversation between friends is much harder, at about 25%, and almost all of that error is in everyday words, not names. Marking catches about 3 in 10 errors in conversation, with 7 in 10 marks on real errors. A language model small enough to ship can make a small, real improvement by rescoring the engine's own hypotheses, but not yet without breaking too many correct messages; limiting it to marked words prevents most of that harm, but leaves too little gain. Prompting a model to choose or to rewrite made things worse every time.

## Thanks

Transcribe stands on other people's open work: k2-fsa's sherpa-ncnn and icefall, Tencent's ncnn, the LibriSpeech and GigaSpeech datasets, VCTK and DEMAND, SCOWL and VarCon by Kevin Atkinson, the CMU Pronouncing Dictionary, the Edinburgh International Accents of English Corpus (CC BY-SA 4.0), llama.cpp, and the authors of the SmolLM, SmolLM2, Pythia, Minueza and Monad models. Thank you to everyone who builds and shares them.

## Data and code

The test harness, scripts and raw results are in Deaftly's source repository, so every figure here can be recomputed.
