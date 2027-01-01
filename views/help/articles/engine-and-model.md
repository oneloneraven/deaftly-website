---
title: "Building Transcribe, Part I: The Engine and Model"
description: "How Deaftly's on-device transcription was built and tested: choosing a speech engine and model, and how accurate it is on a phone."
author: "Nix Crabtree, Founder"
---

# Building Transcribe, Part&nbsp;I: The Engine and Model

By {{ author }}. January 2027.

## 1. Introduction

Deaftly didn’t originally include a speech to text (STT) transcription feature. Live Transcribe from Google is the de facto standard on Android devices and, frustrating as it can be sometimes, it is statistically very accurate. The most accurate in its class. At least, that was our assumption.

Deaftly’s side by side chat was the primary communication feature: two people use the same device to have a conversation by taking turns to type. While this is great at what it does - and relatively unique I think - G (my deaf collaborator) immediately asked if I could build transcription into the app. I was surprised because I was trying to build something new, rather than re-invent the wheel but they explained that, in their experience, hearing people are much more conversational if they can just talk. So if a hearing person could just speak and have their words appear in the chat on their side, and G could reply in turn by typing on their side, a real conversation flow could happen without having to switch constantly between Live Transcribe and a notes app.

As a hearing person, it's really important to me that Deaftly is shaped by deaf people for deaf people. So I started looking into what was possible. 

I founded [One Lone Raven](https://oneloneraven.com) on the principles of ethical, privacy-first tech, so two things were decided before we wrote a single line of code:

**Speech is turned into text on the phone.**
Our privacy-first principle means that we don't transfer or store private data (like a recording of someone else's voice and what they say to you) off of your device unless a) there is a good reason, and b) we have clear, informed consent from you. 

**We check who we buy from.** 
Our ethical tech principle means that we screen every single provider, supplier, and publisher of the tech we use and make the best decisions we can about the tech we use in and for our products. It's not always the answer we want right now but you can read more about this on our [Ethics statement](/ethics/).

That second rule immediately discounted the easy answer. Android has a speech recogniser built in, and on most phones it's Google's. The first issue is that Google is a target of the [BDS Movement](https://bdsmovement.net/no-tech-oppression-apartheid-or-genocide). The second is that we would be passing audio through Google's own process, which has its own internet access to transfer data off your device and it's black-box to us, which in turn means that we don't know what it does or what it sends.

However, it is the benchmark to beat, so we included it in our testing as the baseline to compare our work against. If ours turned out to be bad in comparison, we would have to accept a compromise in order to give our users what they need. I don't think either G or I expected that we'd actually match it - or even beat it in some scenarios - on performance and accuracy.

If you're interested in the deep technical details, read on. The rest of this article is a research paper that describes the five rounds of research, three open-source engines, ten speech models, more than 150,000 words of test speech, some interesting bugs (mostly not ours) and one abandoned idea that went into Deaftly’s Transcribe feature, and what we learned along the way.


## Abstract

Deaftly is an Android app that helps deaf people communicate quickly with hearing people through text. Its Transcribe feature turns a hearing person's speech[^hearing-speech] into text on the phone, with no audio leaving the device. This paper describes how the speech engine and model were chosen, and an evaluation of the shipped system on a phone with two corpora: 819 clips of read[^read-speech] British, Irish and Indian English speech with added café, street and station noise, and 9,786 segments of conversational speech from video calls, with 25 accent labels. On the read speech, the shipped system's word error rate is 4.5% (95% interval 3.4% to 5.8%). On the conversational speech it is 23.4% (21.2% to 25.8%); only 0.7% of those reference words are rare words or names.

[^hearing-speech]: _Transcribing deaf people's speech is a separate facet of this technology, which is necessarily focused on an individual's idiosyncratic speech patterns._
[^read-speech]: _Recorded speech read from text, such as a book or script_

## 2. The system as shipped

Transcribe uses an open-source streaming speech recognition engine from the k2-fsa project called sherpa-ncnn, running on Tencent's ncnn neural network library. The app already used this library for reading text with the camera, so it was a good foundation upon which to build the speech engine. The model is a streaming Zipformer transducer trained by k2-fsa on two corpora: [LibriSpeech](https://huggingface.co/datasets/openslr/librispeech_asr) and [GigaSpeech](https://huggingface.co/datasets/speechcolab/gigaspeech). Its files total 141,314,929 bytes.

Audio from the microphone is fed to the engine in chunks of 100 ms. The engine runs the model once and passes its output to two decoders:

- **Greedy search** takes the single most likely word piece at each step. It writes the text the reader sees and decides when a message ends.
- **Modified beam search** keeps 4 hypotheses with their scores. It runs alongside and supplies the guesses used to correct the text, to find words that may still be wrong and to suggest alternatives.

A message ends after 2.0 seconds of silence following speech, after 2.4 seconds of silence with nothing decoded, or after 20 seconds of continuous speech, when it is split before the last word heard so that no word is cut in two. The engine uses 2 threads, and stores numbers in bfloat16 (Section 5.5 explains why). The model writes in capitals, so the app converts each message to sentence case, then converts spellings to match the phone's English locale (there are four primary variants: American, Canadian and Australian each have their own spellings; all other locales use British spellings), using VarCon.

Three more steps then change the text of a finished message:

- **Correction.** A small model of our own looks at each place where a beam hypothesis differs from the text, by up to three words, and estimates the chance that changing it would remove an error. It makes the change when that chance is 0.625 or more. Its files total 433 KB, and it adds about 3 milliseconds to a message. [Part II](/help/articles/squiggle-whack-a-mole/), Section 8, describes how it was built.
- **Filler words.** Sounds like "um" and "er" are left out, unless the reader turns that off.
- **Capitals.** Spelled-out initialisms are joined ("g c h q" becomes "GCHQ"), and words that SCOWL[^scowl] or our own list holds only with a capital get one.

Each word of a message may be **marked** with a squiggle (a wavy underline). The reader chooses how much is marked:

<div class="table-scroll" role="region" aria-label="Marking levels" tabindex="0">

| Level | What is marked |
|---|---|
| Off | Nothing. |
| Made-up words | Words that are not in the app's word list (SCOWL up to level 60, plus a short list of our own for newer and everyday words that SCOWL leaves out, such as "TikTok" and "app"). |
| Very similar sounds (default) | Also words where a beam hypothesis scoring within 1.0 (log-probability) of the best one has a different word in that position. |
| Similar sounds too | The same, within 2.0. |

</div>

Tapping a marked word shows up to three alternatives: the beam's own alternatives first, then words that sound alike (Double Metaphone) or are within two letters of it, from the same word list with SCOWL taken up to level 70, ordered by how well they sound alike and then by how common they are. When several words are marked together and the beam has no alternative, each made-up word among them is replaced by words that sound like it.

<figure class="diagram"><svg viewBox="0 0 440 680" role="img" aria-labelledby="figure-1-title figure-1-desc"><title id="figure-1-title">The shipped Transcribe pipeline</title><desc id="figure-1-desc">Microphone audio goes to the recogniser, which runs greedy search and beam search side by side. Greedy search gives the text and ends each message; beam search gives hypotheses with scores. Both go through clean-up and British spelling. The correction model then changes the text where a hypothesis is likely to be right, filler words are left out and capitals are added. Two marking rules then run side by side: made-up words not in the app's word list, and disagreement with a hypothesis within the margin. The marks are merged and given up to three alternatives, and the message is shown with wavy marks.</desc><defs><marker id="figure-1-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="diagram-head" d="M2 1L8 5L2 9"/></marker></defs><rect class="diagram-box" x="60" y="10" width="320" height="52" rx="10"/><text class="diagram-title" x="220" y="29" text-anchor="middle" dominant-baseline="central">Microphone audio</text><text class="diagram-sub" x="220" y="47" text-anchor="middle" dominant-baseline="central">16 kHz, 100 ms chunks</text><path class="diagram-line" d="M220 62V86" marker-end="url(#figure-1-arrow)"/><rect class="diagram-engine" x="60" y="90" width="320" height="52" rx="10"/><text class="diagram-title" x="220" y="109" text-anchor="middle" dominant-baseline="central">Recogniser</text><text class="diagram-sub" x="220" y="127" text-anchor="middle" dominant-baseline="central">sherpa-ncnn, Zipformer, 141 MB</text><path class="diagram-line" d="M220 142V158H110V174" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M220 158H330V174" marker-end="url(#figure-1-arrow)"/><rect class="diagram-engine" x="10" y="178" width="200" height="52" rx="10"/><text class="diagram-title" x="110" y="197" text-anchor="middle" dominant-baseline="central">Greedy search</text><text class="diagram-sub" x="110" y="215" text-anchor="middle" dominant-baseline="central">Text, message ends</text><rect class="diagram-engine" x="230" y="178" width="200" height="52" rx="10"/><text class="diagram-title" x="330" y="197" text-anchor="middle" dominant-baseline="central">Beam search, 4 paths</text><text class="diagram-sub" x="330" y="215" text-anchor="middle" dominant-baseline="central">Hypotheses with scores</text><path class="diagram-line" d="M110 230V262" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 230V262" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="10" y="266" width="420" height="52" rx="10"/><text class="diagram-title" x="220" y="285" text-anchor="middle" dominant-baseline="central">Clean-up and spelling</text><text class="diagram-sub" x="220" y="303" text-anchor="middle" dominant-baseline="central">Sentence case, VarCon British spelling</text><path class="diagram-line" d="M110 318V350" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 318V350" marker-end="url(#figure-1-arrow)"/><rect class="diagram-engine" x="10" y="354" width="420" height="52" rx="10"/><text class="diagram-title" x="220" y="373" text-anchor="middle" dominant-baseline="central">Correct the message</text><text class="diagram-sub" x="220" y="391" text-anchor="middle" dominant-baseline="central">Correction model, fillers, capitals</text><path class="diagram-line" d="M110 406V438" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 406V438" marker-end="url(#figure-1-arrow)"/><rect class="diagram-mark" x="10" y="442" width="200" height="52" rx="10"/><text class="diagram-title" x="110" y="461" text-anchor="middle" dominant-baseline="central">Rule 1: made-up word</text><text class="diagram-sub" x="110" y="479" text-anchor="middle" dominant-baseline="central">Not in the word list</text><rect class="diagram-mark" x="230" y="442" width="200" height="52" rx="10"/><text class="diagram-title" x="330" y="461" text-anchor="middle" dominant-baseline="central">Rule 2: disagreement</text><text class="diagram-sub" x="330" y="479" text-anchor="middle" dominant-baseline="central">Hypothesis within margin</text><path class="diagram-line" d="M110 494V526" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M330 494V526" marker-end="url(#figure-1-arrow)"/><rect class="diagram-mark" x="10" y="530" width="420" height="52" rx="10"/><text class="diagram-title" x="220" y="549" text-anchor="middle" dominant-baseline="central">Merge marks, suggest up to 3</text><text class="diagram-sub" x="220" y="567" text-anchor="middle" dominant-baseline="central">Beam alternatives, then sound-alikes</text><path class="diagram-line" d="M220 582V614" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="60" y="618" width="320" height="52" rx="10"/><text class="diagram-title" x="220" y="637" text-anchor="middle" dominant-baseline="central">Message on screen</text><text class="diagram-sub" x="220" y="655" text-anchor="middle" dominant-baseline="central">Wavy marks, tap for menu</text></svg><figcaption>Figure 1. The shipped pipeline. The two searches run side by side on the engine's output. The correction model uses both, and the two marking rules run side by side on theirs.</figcaption></figure>

Two safeguards were added after the problem described in Section 5.5. If the model's internal state ever contains a value that is not a finite number, the recogniser restarts with a fresh state. And a message is never shown or sent if one word in it contains a 1 to 4 character unit repeated 8 or more times.

[^scowl]: _SCOWL (Spell Checking Oriented Word Lists) is an open collection of English word lists by Kevin Atkinson. Each word has a level from 10 to 95, and lower levels hold more common words. Level 60 is the size its author recommends for spell checking, and levels up to 70 cover the words found in most dictionaries._

## 3. Method

### 3.1 Corpora

**Read speech with noise (VCTK and DEMAND).** We chose 20 speakers from the Voice Cloning Toolkit (VCTK) corpus of the University of Edinburgh's Centre for Speech Technology Research, with English, Scottish, Irish, Northern Irish, Indian and Welsh accents: up to 4 per accent, 2 women and 2 men where the corpus allowed. VCTK has only 3 usable Indian-accented speakers (1 woman, 2 men) and 1 Welsh-accented speaker (a woman). Six sentences were drawn at random from each speaker. Three sentences were drawn twice for the same speaker, leaving 117 distinct recordings: 24 each for English and Scottish accents, 23 Northern Irish, 22 Irish, 18 Indian and 6 Welsh.

Each recording was used clean, and mixed with each of three recordings of background noise from DEMAND (the Diverse Environments Multichannel Acoustic Noise Database: café, street and train station) at signal-to-noise ratios of 10 dB and 5 dB. That gives 819 distinct clips, 47.5 minutes of audio. Earlier rounds used a set of 840 that counted the three repeated sentences twice.

**Conversational speech (EdAcc).** The Edinburgh International Accents of English Corpus (EdAcc, CC BY-SA 4.0) contains video-call conversations between friends. It comes in two splits with no conversation in common, and we used them for different jobs.

- **The validation split gives the accuracy figures in Section 5.** It has 9,786 segments, 15.3 hours and 147,852 reference words, from 62 speakers in 31 conversations, with 25 accent labels covering first- and second-language English. The engine and the correction model were not trained on it, and no setting was chosen with it.
- **The test split was used for development.** Before running any experiment, we divided its 30 conversations into two halves, balanced by accent family, with a fixed random seed. One half, 4,508 segments, later became training data for the correction model, along with recordings of meetings from the AMI corpus. The other, of which 1,523 segments were run on the phone, was used to choose its settings. Because of that, this split can't fairly measure the finished system. Section 5.1 uses it only to compare accents, before correction.

### 3.2 Running the shipped app on a phone

The transcripts in Sections 5.1 to 5.4 come from the app's own code running on a OnePlus 13 (Snapdragon 8 Elite) between 13 and 16 December 2026. An instrumented test feeds each clip through the same recogniser, spelling conversion and marking code the app uses, in 100 ms chunks, with half a second of silence before the clip and 3 seconds after it, and a fresh recogniser for each clip. For every message it records the text shown, every beam hypothesis with its score, the marks and suggestions at each level, and timings and memory. The phone was charging with the screen on.

The correction model was then applied to those transcripts on a laptop, with the code that trained it. The app's version is tested to make the same changes as that code on 1,609 messages. Leaving out filler words does not affect the scores, because scoring removes them anyway (Section 3.3). Three later changes are not included: joining spelled-out initialisms; splitting long messages between words, so a word cut in two at 20 seconds still counts as an error here; and adding our own words to the word list, which changed none of the corrected text when we checked it on the conversational segments.

**A mistake we found in our own test.** Our first run, on 10 and 11 December, fed each clip from its very first sample with no silence before it. The engine misses speech that starts at the first sample, so the test was losing opening words that it should have caught. Half a second of silence fixed it. On the same 9,786 conversational segments, before correction, the word error rate fell from 24.2% to 23.6%. On the read speech it rose slightly, from 4.4% to 4.5%. The app now feeds the engine half a second of silence when it starts listening, for the same reason. The engine comparisons in Section 4 were made before we knew this.

### 3.3 Scoring

Reference and transcript are normalised the same way before scoring: lower case, punctuation and corpus annotation tags removed, filler words removed, contractions expanded, and spellings mapped to British forms. **Word error rate (WER)** is the number of substituted, deleted and inserted words divided by the number of reference words.

Not every error matters equally. Our readers are deaf people having everyday conversations, and no speech model can be expected to spell an unfamiliar surname. So each reference word is put into one of three classes using SCOWL's frequency levels: **everyday** (level 50 or below), **rare** (levels 55 to 95, or listed only as a proper name), and **unlisted**. Alongside WER we report **everyday WER**: errors on everyday reference words, plus all inserted words, divided by the number of everyday reference words. A correction method that only learns to spell rare names cannot improve it; one that breaks common words is penalised by it.

### 3.4 Statistics

Clips from the same speaker or conversation are not independent, so every interval is a 95% cluster bootstrap: 10,000 resamples of whole speakers (VCTK) or whole conversations (EdAcc), with a fixed seed. Paired comparisons also report how many clips got better and worse, with an exact two-sided sign test.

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

Google's recogniser was ahead. In café noise it made 22% fewer errors than the best open engine. We chose sherpa-ncnn as the engine because it was the most accurate open engine measured in café noise, and because it shares the ncnn library the app already ships. Neither LibriSpeech model was good enough, and both had been trained only on audiobooks read mostly by American speakers.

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

The model files total 141 MB, against an app that was then under 20 MB to download. We tried to shrink the model with ncnn's int8 quantisation. The smallest part, the joiner, converted and worked, but the converted encoder never loaded: sherpa-ncnn uses custom layer types that ncnn's model tools do not recognise. We kept no logs of these attempts, so this is reported as an observation from an investigative spike only. We chose to ship the full model inside the app over the alternatives: download it on first use, which would have needed additional permissions and infrastructure; or ship the smaller and much less accurate model. We regenerated the model files ourselves from k2-fsa's original checkpoint with icefall's published export script. The decoder and joiner came out byte-identical to the published files; the encoder differed in 9,081 bytes, and five test clips gave the same text.

### 4.3 Round three: newer models

Newer English streaming models run on sherpa-onnx, which needs Microsoft's ONNX Runtime. Microsoft is a BDS target, so we had ruled them out without measuring. Having now built something viable, we decided to measure these newer models on a laptop to find what, if anything, we were giving up.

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
- Kroko was more accurate than the shipped model in every column and half the size, but showed the first words of a message a median of 1.90 seconds after speech began, against 1.13 seconds. This increased lag and the unsettled status of its licence discounted it.
- Nemotron was the most accurate by a clear margin, but 662 MB. NeMo at 480 ms was ahead on clean speech (2.0% against 4.1%) and across all noise (4.0% against 5.0%), and level in café noise. NeMo at 80 ms was worse than the shipped model in noise. VCTK is part of Nemotron's training data, so its figures may be flattered.
- NVIDIA is not on the BDS lists, however The American Friends Service Committee (a Quaker organisation that shared the 1947 Nobel Peace Prize [for its relief work and its help for refugees](https://encyclopedia.ushmm.org/content/en/article/quakers), including Jews fleeing the Nazis) lists it as a supplier to the Israeli military and its significant investment in R+D centres in Israel is a matter of public record. There was no doubt that any gain over what we already had could not justify that.

Result: No change was made.

## 5. The shipped system on a phone

### 5.1 Accuracy

On the 819 read-speech clips, every reference word falls in the everyday class, so everyday WER and WER are the same.

<div class="table-scroll" role="region" aria-label="Word error rate of the shipped system on read speech" tabindex="0">

| Condition | Word error rate (95% interval) |
|---|---|
| Clean | 4.2% (2.6% to 6.1%) |
| Café, 10 dB | 4.3% (3.1% to 5.7%) |
| Café, 5 dB | 7.2% (4.8% to 10.2%) |
| Station, 10 dB | 3.4% (2.2% to 4.8%) |
| Station, 5 dB | 4.8% (3.4% to 6.4%) |
| Street, 10 dB | 3.9% (2.8% to 4.9%) |
| Street, 5 dB | 3.9% (2.8% to 5.0%) |
| **All 819 clips** | **4.5% (3.4% to 5.8%)** |

</div>

Each condition has 117 clips and 934 words, so differences of a point or two between conditions are within the intervals. One in four clips (24.9%) had at least one error. Correction barely matters here: it changed one clip, for the better.

Conversation is much harder. On the 9,786 EdAcc validation segments, the WER is 23.4% (95% interval 21.2% to 25.8%) and the everyday WER is 22.8%. Only 1,103 reference words (0.7%) are rare and 522 (0.4%) unlisted, so names and unusual words are a very small part of the error. The errors are mostly common words in fast, overlapping, informal speech.

Correction is a small part of that result. Without it the WER is 23.6%. It changed 421 segments, leaving 280 with fewer errors and 65 with more, which is 266 fewer errors in all (the interval of the difference is −0.22 to −0.14 points).

The validation split has too few conversations in some accent families to compare them, so we compared accents on the 6,031 test split segments we ran, before correction. The everyday WER ranges from 15.9% for South Asian speakers to 31.4% for East and South East Asian speakers, with African speakers at 30.6%. There are only 2 to 17 conversations per family and the intervals overlap widely, so these figures should not be read as a ranking.

The figure in our earlier tests (5.4%) was scored with a simpler normaliser that did not map American spellings to British or expand contractions. Scored the same way, the transcripts from before and after the change described in Section 5.5, both without silence before each clip, have the same error rate (4.45% and 4.44%), and 798 of the 819 are identical.

### 5.2 Greedy or beam search for the text?

The app's text starts from greedy search. Beam search's own first choice would be worse. On the read speech, before correction, it has a WER of 5.7% against 4.5%, with 90 clips worse and 15 better (sign test p < 0.001). On conversation its everyday WER is 23.5% against 23.0%, and the interval of the difference is +0.3 to +0.7 points. Greedy search stays. (sherpa-ncnn orders hypotheses by score per word piece, so its first choice is not always the hypothesis with the highest total score.)

### 5.3 Speed and memory

On the read speech, the engine processed a second of audio in 0.125 seconds on average (95th percentile 0.129), and the slowest 100 ms chunk took 61 ms. A message appeared a median of 2.26 seconds after the audio ended, which is the 2.0 second pause rule plus processing. The app's memory (proportional set size, in MB of 10⁶ bytes) peaked at 285 MB, and loading the model took a median of 1.04 seconds.

The conversational run was less steady: 0.137 seconds per second of audio on average, but 0.257 at the 95th percentile, with memory peaking at 432 MB. In 835 of the 9,786 segments, at least one 100 ms chunk took longer than 100 ms to process, and the slowest took 1.3 seconds. In our first run over the same segments, no chunk took longer than 86 ms, so this comes from the state of the phone and not from the speech. The phone's background cleaner stopped the test 22 times during the run, which also covered the other recordings, but we did not find the cause of the slow chunks.

These figures don't include the correction model. We timed it separately on the same phone, over 1,609 messages: a median of 0.7 milliseconds a message, and 6.1 at most.

### 5.4 Messages that never appear

In 1,361 of the 9,786 conversational segments, no message appeared. Most were very short: a median of 0.22 seconds of audio, and 1,036 of them had no words or one word in the reference. They hold 1.8% of the reference words. Without the half second of silence before each clip, it was 1,982 segments. Our test also starts a fresh recogniser for every segment, whereas the app keeps one running for the whole conversation, so short replies may do better in use than here. We have not measured by how much.

### 5.5 A long-running failure, and its fix

Early in real use, a screen filled with "dedededede", about 550 characters, after Transcribe was left on while nobody was speaking. It never happened on a laptop. On the phone we reproduced it by feeding all 819 read-speech clips, one after another, through a single recogniser, like one long conversation: 47.5 minutes of speech with 3 seconds of silence after each clip. It failed 991 seconds in, during café noise, and every one of the remaining 667 clips then produced only "dededede".

The model carries a memory, its encoder state, from each chunk to the next, and the app keeps one recogniser for as long as it is listening. On phones, ncnn stores numbers in 16-bit half precision by default, which cannot hold a value above 65,504. One value in that state grew past it, became infinite and then not a number, and everything that depended on it was garbage from then on. ncnn uses 32-bit numbers on a laptop, which is why it never appeared there.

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

On a Pixel 6a, an upper mid-range phone from 2022, the engine processed a second of audio in 0.178 seconds with greedy search alone and 0.185 seconds with beam search alongside it, against 0.100 and 0.121 on the OnePlus 13: about 1.5 to 1.8 times as long, and still more than five times faster than speech. That was measured before the bfloat16 change. Cheaper phones are unmeasured at time of writing because we don't have any right now.

## 6. Limitations

- **One phone, one session per corpus.** Speed was measured on a OnePlus 13 while charging, and the long conversational run was slower than the read-speech run for reasons we did not separate.
- **A fresh recogniser for each clip.** The app keeps one recogniser running, so short utterances may do better in use than here (Section 5.4).
- **Correction was scored on a laptop.** The app's version makes the same changes in tests, but we haven't repeated the whole run on the phone with it switched on.
- **Recorded noise, not real places.** The noisy read speech is clean speech mixed with recorded noise. EdAcc is real conversation, but over video calls, not at a counter.
- **Accents.** VCTK gives 1 to 4 speakers per accent, and EdAcc's test split 2 to 17 conversations per accent family, so per-accent results are indicative only.

## 7. Conclusion

An open speech model running entirely on the phone transcribes read British, Irish and Indian English at a word error rate of 4.5%. In our comparison it was as accurate as Google's recogniser on clean speech and probably more accurate in café noise. Conversation between friends is much harder, at about 23%, and almost all of that error is in everyday words, not names. [Part II](/help/articles/squiggle-whack-a-mole/) continues with marking and correction, and a further part will report training a conversational model of our own once that work has results.

## Thanks

Transcribe stands on other people's open work: k2-fsa's sherpa-ncnn and icefall, Tencent's ncnn, the LibriSpeech and GigaSpeech datasets, VCTK and DEMAND, SCOWL and VarCon by Kevin Atkinson, the AMI Meeting Corpus (CC BY 4.0), and the Edinburgh International Accents of English Corpus (CC BY-SA 4.0). Thank you to everyone who builds and shares them.

## Data and code

The test harness, scripts and raw results are in [Deaftly's source repository](https://github.com/oneloneraven/deaftly), so every figure here can be recomputed.
