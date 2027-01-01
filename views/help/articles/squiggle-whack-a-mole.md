---
title: "Building Transcribe, Part II: Squiggle Whack-a-mole"
description: "What we tried to catch and correct Transcribe's mistakes: marking words that may be wrong, suggestions, very small language models and sentence context."
author: "Nix Crabtree, Founder"
---

# Building Transcribe, Part&nbsp;II: Squiggle Whack-a-mole

## Abstract

[Part I](/help/articles/engine-and-model/) described how Deaftly's Transcribe was built and how accurate it is on a phone. This part reports what we tried in order to show the reader which words may be wrong, and to correct them. At the default level, marking catches 27% of misheard words in read speech and 29% in conversation, while marking 1.7% and 2.2% of correct words. Of five ways of using a small language model, only rescoring the engine's alternative hypotheses improved accuracy. SmolLM2-135M-Instruct reduced errors on everyday words by 2.5% on held-out conversation and by 18% on read speech, but turned about 1% of correct messages into wrong ones and needed 212 MB of memory, so it does not meet the bar we set before testing. Allowing it to change only words the app already marks brought the harm within our limit but halved the gain. Asking a model to choose between hypotheses, or to rewrite the message, made transcripts worse in every one of 40 configurations. Finally, using a word trigram model's view of sentence context to remove marks on words that fit their sentence, or to add marks where a commonly confused word fits better, traded false alarms against missed errors rather than reducing both, and on a further 9,786 conversational segments only one version of the context veto beat lowering the shipped marking margin, by too little to notice.

## 1. Introduction

Transcribe draws a wavy underline, a squiggle, under words it may have misheard. This part covers three questions:

1. Can the app tell the reader which words it may have misheard, and offer likely alternatives? (Sections 3 and 4)
2. Can a very small language model, 150 MB or less, correct the transcription? (Section 5)
3. Can sentence context make marking more accurate? (Section 6)

The shipped system, including its marking levels, is described in [Part I, Section 2](/help/articles/engine-and-model/).

## 2. Method

The corpora, the phone runs, scoring and statistics are described in [Part I, Section 3](/help/articles/engine-and-model/). The language model experiments in Section 5 worked on the phone transcripts on a laptop; their speed and memory were measured separately on the same phone (Section 5.5).

### 2.1 Harm and fix rates

For a correction method we also report the **harm rate**, the share of messages that were exactly right before and are wrong after, and the **fix rate**, the share that were wrong before and exactly right after. A method that fixes two messages and breaks one is not acceptable to a reader who cannot check the audio.

### 2.2 Decision rules

These were written down before the experiments in Section 5 began. A correction method is worth building only if, on the held-out test data, it:

- reduces everyday WER by at least 5% of its value, with the 95% interval of the difference entirely below zero;
- harms at most 0.5% of messages;
- adds at most 300 ms per message at the 95th percentile on the phone, uses a model file of 150 MB or less, and adds at most 200 MB of memory.

## 3. Marking words that may be wrong

### 3.1 Why

During real use, voice typing turned "book" into "bouque". A hearing reader can sound that out. G pointed out that a deaf reader often cannot, and that a familiar wrong word, like "boat", is easier to work out from context than an invented one. Nothing on screen told the reader which words to doubt.

### 3.2 How marking was designed

**Disagreement between hypotheses.** Beam search keeps several hypotheses with scores. If one scoring close to the best has a different word in some position, that word is worth checking. The closeness threshold, a difference in log-probability, trades errors caught against correct words marked.

**Words that are not words.** A word the engine invents is not in a dictionary, so the app checks each word against SCOWL, a long-standing open English word list by Kevin Atkinson that also grades how common each word is.

**Two decoders.** With beam search writing the text, the engine often failed to end a message: in 40 of the 819 read-speech clips no message appeared even after 3 seconds of silence, against 1 with greedy search, and many messages gained a word nobody said. We traced this to how sherpa-ncnn's beam search merges hypotheses and ranks them in silence. Rather than patch the engine, the app runs the model once and feeds its output to both decoders: greedy search writes the text and ends messages, and beam search only supplies alternatives. On the 819 clips every message was identical to greedy search alone, and processing a second of audio went from 0.100 to 0.121 seconds.

**Spelling.** The model writes American spellings, so the app converts them using VarCon, a companion list to SCOWL. Only spelling changes, never vocabulary, and a word changes only if every entry for it agrees, so pairs that depend on meaning, like check and cheque, are left as heard.

### 3.3 How well marking works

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

### 3.4 An idea we dropped

Marking cannot see a real word that replaced a phrase, such as "I need to book a table" heard as "Anita book a table". We tested an idea to find rare words that sound like a sequence of two or three common words, using the CMU Pronouncing Dictionary, and to rank the candidate phrases with a word-sequence language model published with LibriSpeech.

Finding the phrases worked: for "anita" it found "I need a" and "I need to". But the phrase error is rare. On the EdAcc transcripts there were 1,931 errors on rare words, of which 49 were a phrase heard as one word, and between 20 and 23 remain once contractions and compound words are set aside, depending on how those are counted: about 1 in every 6,500 to 7,500 reference words. The most generous setting offered the right phrase 17 times while marking 2,146 correct words. We dropped it.

## 4. Suggestions for marked words

Tapping a marked word shows up to three alternatives. On read speech, the first suggestion was the right word for 27 of the 50 marked words that were substituted for a single other word, and when it was not first, it was not offered at all. In conversation the right word was first for 13.7% of such marked words and in the top three for 15.7%. The app's full candidate list, up to 20 words deep, contains the right word for only 18% of them (on development data), so better ordering could gain at most about 2 points; Section 5 tests that.

## 5. Can a very small language model correct the transcription?

A language model predicts how likely a sequence of words is. A transcript that reads oddly to a language model may be wrong, and of several hypotheses, the one it finds most likely may be right. Earlier, informal tests of four models from 386 MB to 1.8 GB had found that they mostly made things worse, but those tests had flaws: no stop sequence, no worked examples, no context, a single prompt, and 15 messages. This section reports a structured re-test, limited to models of 150 MB or less, which could ship inside the app.

### 5.1 Models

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

### 5.2 Five approaches

- **A, rescoring.** Each of the engine's hypotheses gets a combined score: the engine's own score, plus λ times the language model's log-probability for the whole message, plus β per word. The highest wins. Optionally, the language model sees the previous message (its last 60 words) as context. No text is generated, so the model cannot invent anything.
- **B, reordering suggestions.** For a marked word, each candidate from the app's own list is put into the sentence and the language model scores the result.
- **C, choosing.** An instruction-tuned model is shown the message and its distinct alternatives as numbered options, and a grammar allows it to answer only with an option number.
- **D, rewriting.** An instruction-tuned model is asked to write the corrected message, with 0, 3 or 8 worked examples from development data, with and without context. Optionally, a guard keeps the original if the rewrite changes more than 1, 2 or 3 words.
- **E, marking by surprise.** A word is marked when the language model finds it very unlikely, alone or added to the default marking.

All tuning used EdAcc development data: 1,000 segments for A, B and E, and 400 of those for C and D. An approach went to the held-out test data only if it improved on development data.

### 5.3 Results on development data

**C and D made things worse in every configuration.** Across the four instruction-tuned models, ten prompt variants and the guards, none reduced everyday WER. SmolLM-135M and Minueza nearly always chose option 1, which is the shown text, so changed almost nothing. SmolLM2-135M-Instruct chose differently and was worse: everyday WER rose by 3% to 7%, and 3% to 6.5% of correct messages were made wrong. Rewriting without a guard multiplied the error rate by two to three and a half for SmolLM2 and by four to six for the others: the models copied the worked examples, repeated phrases, and added or dropped words. With a guard of one word, rewriting changed so little that it did almost nothing, and where it changed anything it made more messages worse than better.

**E did not beat existing marking.** At every threshold, surprise alone or added to the default level was dominated by the existing "similar sounds" level, which marks 32% of errors with 69% of its marks on errors.

**B had almost nothing to work with.** The right word was anywhere in the app's 20 candidates for only 18% of marked words, against 16% already in the top three. No model's ordering improved on the app's own.

**A improved accuracy.** With context, the best settings for SmolLM2-135M and SmolLM2-135M-Instruct were λ = 0.5 and β = 0, reducing everyday WER on the 1,000 development segments from 26.2% to 25.1%. Those two went to the test data, with the trigram model as a reference. We also tried a confidence gate that keeps the shown text unless a hypothesis beats it by a margin; it reduced the gain to under 1%, because the shown text was one of the beam's hypotheses for only 594 of 969 messages.

### 5.4 Held-out results for rescoring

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

### 5.5 Speed and memory on the phone

We built llama.cpp for the phone and measured how fast SmolLM2-135M-Instruct reads text, which is all rescoring needs. Rescoring a message means reading the context and each distinct hypothesis: a median of 57 word pieces, and 219 at the 95th percentile.

<div class="table-scroll" role="region" aria-label="Language model speed on the phone" tabindex="0">

| SmolLM2-135M-Instruct on the OnePlus 13, 2 threads | 8-bit | 4-bit |
|---|---|---|
| Word pieces per second, reading 256 | about 1,420 | about 330 |
| Time for 256 word pieces | about 0.18 s | about 0.77 s |
| Peak memory | 212 MB | not measured |

</div>

The 4-bit file is smaller but four times slower on this phone. The 8-bit model would add about 0.18 seconds to a long message, within our 0.3 second limit, but 212 MB of memory, over our 200 MB limit, on top of the 362 to 422 MB the app already uses while transcribing.

### 5.6 Reducing harm

A follow-up experiment tested whether rescoring could be made to harm fewer messages. We fixed the variants, the way a setting would be chosen on the development data, and the decision rules before scoring any of them:

- **Margin:** replace the shown text only if the best hypothesis beats it by more than a set amount.
- **Marked words only:** replace the shown text only if every word that changes lies inside a word or phrase the app already marks, at the default level or the broader one.
- **Suggestion order:** never change the text; instead, use the model to order the alternatives offered when a marked word is tapped.

For each of the first two, we chose the setting with the lowest error rate whose harm on the development data was at most 0.5%, then ran it once on the held-out data.

<div class="table-scroll" role="region" aria-label="Rescoring variants on held-out conversation" tabindex="0">

| SmolLM2-135M-Instruct, 8-bit | Everyday WER | Change (95% interval) | Messages made wrong |
|---|---|---|---|
| Shipped | 24.68% | | |
| Rescoring, no restriction (Section 5.4) | 24.07% | −2.5% (−3.2% to −1.5%) | 1.13% |
| With a margin | 24.66% | −0.1% (−0.3% to +0.1%) | 0.58% |
| Only inside marks, default level | 24.35% | −1.3% (−1.8% to −0.8%) | 0.38% |
| Only inside marks, broader level | 24.34% | −1.4% (−1.8% to −0.8%) | 0.51% |

</div>

Restricting changes to marked words brings harm within our limit at the default level, but halves the gain, to 1.3%. The margin removes nearly all of the gain. The 4-bit model gave the same results to within 0.1 points. Ordering the alternatives by the model made things worse: tapping the first alternative fixed the message for 22.0% of marks, against 25.3% with the app's own order (interval of the difference −4.0 to −2.2 points, 3,303 marks).

### 5.7 Verdict

A very small language model can improve the transcription, but only by scoring the engine's own hypotheses, never by generating text. On held-out conversation the gain is 2.5% of everyday errors, half of our 5% threshold, and it breaks twice as many correct messages as we would accept. Restricting it to words the app already marks brings the harm within our limit, but the gain falls to 1.3%. On read speech the gain is larger, but read speech is not what Transcribe is for. We are not adding it.

## 6. Can sentence context make marking more accurate?

Both marking rules in Part I, Section 2 judge a word by the engine's uncertainty alone. Neither asks whether the word makes sense where it is, which is what a word processor's grammar checker does. The errors suggest this matters. In the EdAcc development half, 45% of errors are real words in the wrong place, such as "they" heard as "the" or "in" heard as "and", and the default level marks only 23% of them. Of the 411 marks on correct words, 360 come from disagreement between hypotheses, mostly on short everyday words: a correct "the" can be marked because the engine was unsure, although the sentence around it leaves no doubt.

This experiment tested whether a model of sentence context can remove marks that are not needed and add marks that are. It was exploratory: each change ends as adopt, more research or drop. The plan, including those rules, was fixed before anything was scored.

### 6.1 Method

The experiment used the phone transcripts from Part I, Section 5. We reimplemented the app's marking code on a laptop and checked that it reproduced every mark the phone made: 1,494 messages in the development half, 4,254 in the test half and 818 in the read speech.

A word's **context score** is the average log-probability, under a word trigram model, of the three-word windows that contain it. The model is the pruned trigram released with LibriSpeech, built from audiobook text, with 200,003 words, 2.45 million word pairs and 1.13 million triples, 34 MB compressed. It is a table of counts, not a neural network, and cannot generate text.

Three changes were tested, alone and together:

- **Abbreviations.** SCOWL's abbreviation lists, up to level 60, are added to the word list, so "TV", "UK" and "covid" are no longer marked as made-up words.
- **Context veto.** A mark made only by disagreement is removed when the shown word fits its context, meaning its context score is above a threshold, and no alternative in its menu fits about as well, meaning the shown word's score beats every alternative's by a margin. Each of the two tests was also run alone.
- **Confusion sets.** From the development half, we listed pairs of real words where one was heard as the other at least a set number of times. An unmarked word with such a partner is marked when the partner fits the context better by a margin.

Two measures were used: **false alarms**, correct words marked as a share of correct words, and **errors marked**, wrong words marked as a share of wrong words. Thresholds were chosen on the development half: for the veto, the fewest false alarms while losing at most 1 point of errors marked; for confusion sets, the most errors marked while adding at most 0.2 points of false alarms. The test half and the read speech were then scored once. A change is adopted if it improves one measure, with the 95% interval of the difference clear of zero, without worsening the other or the read speech, at an acceptable cost. It is dropped if it improves neither.

<figure class="diagram"><svg viewBox="0 0 440 402" role="img" aria-labelledby="figure-1-title figure-1-desc"><title id="figure-1-title">Where each tested change acts</title><desc id="figure-1-desc">Three stages: the shown text, marking, and the alternatives offered for a marked word. On the shown text, rescoring, choosing or rewriting with a language model was not adopted (Section 5). On marking, surprisal marking lost to the shipped rules (Section 5), abbreviations and confusion sets need more research, and the context veto was dropped (Section 6). On the alternatives, reordering them by a language model made things worse (Section 5).</desc><defs><marker id="figure-1-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="diagram-head" d="M2 1L8 5L2 9"/></marker></defs><rect class="diagram-box" x="10" y="10" width="130" height="52" rx="10"/><text class="diagram-title" x="75" y="36" text-anchor="middle" dominant-baseline="central">Shown text</text><rect class="diagram-box" x="10" y="82" width="130" height="238" rx="10"/><text class="diagram-title" x="75" y="201" text-anchor="middle" dominant-baseline="central">Marking</text><rect class="diagram-box" x="10" y="340" width="130" height="52" rx="10"/><text class="diagram-title" x="75" y="366" text-anchor="middle" dominant-baseline="central">Alternatives</text><path class="diagram-line" d="M140 36H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 108H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 170H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 232H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 294H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 366H166" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="170" y="10" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="29" text-anchor="middle" dominant-baseline="central">Rescore, choose or rewrite</text><text class="diagram-sub" x="300" y="47" text-anchor="middle" dominant-baseline="central">Section 5: not adopted</text><rect class="diagram-box" x="170" y="82" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="101" text-anchor="middle" dominant-baseline="central">Surprisal marking</text><text class="diagram-sub" x="300" y="119" text-anchor="middle" dominant-baseline="central">Section 5: lost to shipped rules</text><rect class="diagram-engine" x="170" y="144" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="163" text-anchor="middle" dominant-baseline="central">Abbreviations</text><text class="diagram-sub" x="300" y="181" text-anchor="middle" dominant-baseline="central">Section 6: more research</text><rect class="diagram-engine" x="170" y="206" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="225" text-anchor="middle" dominant-baseline="central">Context veto</text><text class="diagram-sub" x="300" y="243" text-anchor="middle" dominant-baseline="central">Section 6: dropped</text><rect class="diagram-engine" x="170" y="268" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="287" text-anchor="middle" dominant-baseline="central">Confusion sets</text><text class="diagram-sub" x="300" y="305" text-anchor="middle" dominant-baseline="central">Section 6: more research</text><rect class="diagram-box" x="170" y="340" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="359" text-anchor="middle" dominant-baseline="central">Reorder by language model</text><text class="diagram-sub" x="300" y="377" text-anchor="middle" dominant-baseline="central">Section 5: made worse</text></svg><figcaption>Figure 1. Where each tested change acts. Highlighted changes are those in Section 6; they change only which words are marked, never the text.</figcaption></figure>

### 6.2 Results

<div class="table-scroll" role="region" aria-label="Sentence context results" tabindex="0">

| Change | False alarms | Errors marked | Outcome |
|---|---|---|---|
| Shipped default level | 2.15% | 28.5% | |
| Abbreviations | −0.10 (−0.13 to −0.07) | −0.22 (−0.37 to −0.13) | More research |
| Context veto | −0.17 (−0.22 to −0.12) | −1.20 (−1.68 to −0.75) | More research |
| Veto, second test alone | −0.14 (−0.25 to −0.06) | −1.33 (−1.59 to −0.97) | More research |
| Confusion sets | +0.15 (+0.11 to +0.19) | +0.51 (+0.36 to +0.79) | More research |
| All three | −0.12 (−0.17 to −0.06) | −0.91 (−1.48 to −0.39) | More research |

</div>

Differences are in percentage points from the shipped default level on the conversational test half, with 95% intervals. The first test of the veto alone, whether the shown word fits its context, could not meet the development limit at any threshold: words that read well were about as likely to be wrong as right. Larger confusion sets marked far more errors but also far more correct words, so the development rule chose a set of only two pairs. In the read speech, no change made either measure worse.

Every change improved one measure and worsened the other, which our rules class as needing more research. None is adopted.

### 6.3 What the results show

Each change moves marking along a trade-off: fewer marks mean fewer false alarms but also fewer errors marked. The shipped levels give a reference. Going from made-up words to the default level, each extra point of false alarms brings 10.4 points of errors marked; from the default level to similar sounds, 5.8 points. The veto gives up 7.1 points of errors marked for each point of false alarms it removes, less than the 10.4 points lost by moving down the shipped levels, so it appeared to be a better trade than simply marking less. Section 6.4 tests this against the measured curve and finds it is not. Confusion sets gain only 3.4 points of errors marked per point of false alarms added, a worse trade than choosing the similar sounds level. These comparisons were not planned before scoring, and the shipped levels give only two points on the curve, between which we interpolated.

The veto removes the marks it was designed for. In the development half it cleared the marks in "I know one thing", "that makes me sad" and "once or twice a week", whose alternatives (things, think, tying; them, him, my; weeks, age, ago) fit worse. But it also cleared marks on real errors whose shown word happens to read well. The abbreviation change removed 84 marks in the test half: correct removals on "TV" and "covid", but also marks on fragments such as "sci" and "da" that SCOWL lists as abbreviations and that were wrong. A short list of real abbreviations should keep the first without the second.

On the phone, the trigram would need a compact format, and its size, memory and speed there were not measured. It was built from audiobooks, so a model of conversational text might do better. Section 6.4 measures the shipped trade-off directly, tests the veto against it with a conversational model as well as this one, and tests a short abbreviation list on new data, since the test half has now been used.

### 6.4 The veto against the measured trade-off

Section 6.3's comparison rested on two shipped levels and an audiobook model, so we tested the veto again, more strictly, on data not used before.

**Data.** The validation half of the conversational corpus, 9,786 segments and 15.3 hours from 62 speakers in 31 conversations, none of whom appear in the half used above, was run once through the shipped app on the same phone. The laptop marking code reproduced every one of its 9,169 messages. The earlier conversational half was used only to choose settings.

**The shipped curve.** Instead of two levels, the shipped marker was run at disagreement margins from 0 to 2 in steps of 0.05, giving a curve of false alarms against errors marked (Figure 2).

**Two models.** The audiobook trigram from Section 6.1, and a conversational trigram we built from the AMI meeting transcripts, about a million words of recorded meetings, at 6.0 MB compressed.

**The comparison.** Each veto was compared with the shipped margin that gives the same false-alarm rate on the tuning data. It counts as better only if it marks more errors on the new data, with the 95% interval clear of zero, without more false alarms, and without making the read speech worse.

The curve has a gap. Even at margin 0 the disagreement rule marks every word where an equally scored hypothesis differs, so no shipped setting lies between marking only made-up words (0.3% false alarms, 7.4% of errors marked) and margin 0 (1.5%, 24.1%). Under our first selection rule, every veto setting fell in that gap and was compared with the distant made-up-words point, which made it look 6 to 8 points better. We changed the rule before scoring the new data: settings were chosen only where the curve is measured, and the best settings inside the gap are reported separately.

<figure class="diagram"><svg viewBox="0 0 440 320" role="img" aria-labelledby="figure-2-title figure-2-desc"><title id="figure-2-title">Errors marked against false alarms on the validation split</title><desc id="figure-2-desc">The shipped marker at disagreement margins from 0 to 2 forms a rising curve from 1.5% false alarms and 24% errors marked to 2.6% and 31%. Made-up words only sits at 0.3% and 7%, with no shipped setting between it and margin 0. The four vetoes chosen on tuning data sit on the curve. The four vetoes chosen inside the gap sit close to the straight line between made-up words only and margin 0.</desc><path class="chart-grid" d="M52.0 14V268"/><text class="chart-tick" x="52.0" y="286" text-anchor="middle">0%</text><path class="chart-grid" d="M176.0 14V268"/><text class="chart-tick" x="176.0" y="286" text-anchor="middle">1%</text><path class="chart-grid" d="M300.0 14V268"/><text class="chart-tick" x="300.0" y="286" text-anchor="middle">2%</text><path class="chart-grid" d="M424.0 14V268"/><text class="chart-tick" x="424.0" y="286" text-anchor="middle">3%</text><path class="chart-grid" d="M52 268.0H424"/><text class="chart-tick" x="44" y="268.0" text-anchor="end" dominant-baseline="central">0%</text><path class="chart-grid" d="M52 195.4H424"/><text class="chart-tick" x="44" y="195.4" text-anchor="end" dominant-baseline="central">10%</text><path class="chart-grid" d="M52 122.9H424"/><text class="chart-tick" x="44" y="122.9" text-anchor="end" dominant-baseline="central">20%</text><path class="chart-grid" d="M52 50.3H424"/><text class="chart-tick" x="44" y="50.3" text-anchor="end" dominant-baseline="central">30%</text><text class="chart-tick" x="238.0" y="312" text-anchor="middle">False alarms</text><text class="chart-tick" transform="rotate(-90)" x="-141.0" y="14" text-anchor="middle">Errors marked</text><path class="chart-gap" d="M86.7 214.2L239.1 93.4"/><polyline class="chart-curve" points="239.1,93.4 245.3,91.1 250.0,89.2 253.5,86.7 258.1,85.4 260.9,84.3 263.3,83.2 266.3,82.0 268.1,80.9 270.9,79.7 274.0,78.7 276.3,77.0 279.5,76.0 283.1,74.7 286.3,73.6 289.7,72.4 292.2,70.8 295.7,69.3 298.4,68.2 301.5,66.8 304.9,65.4 309.4,63.9 314.1,62.5 316.3,61.1 319.6,60.2 323.7,58.6 326.6,57.0 329.7,54.9 333.1,53.6 336.9,52.3 341.6,51.4 345.0,50.2 350.2,49.1 353.8,48.1 357.6,46.8 360.9,45.7 365.4,44.5 368.7,43.9 372.2,42.8 376.1,41.4 379.8,40.5"/><circle class="chart-shipped" cx="86.7" cy="214.2" r="4"/><circle class="chart-shipped" cx="239.1" cy="93.4" r="4"/><circle class="chart-shipped" cx="304.9" cy="65.4" r="4"/><circle class="chart-shipped" cx="379.8" cy="40.5" r="4"/><circle class="chart-gap-veto" cx="122.4" cy="184.8" r="4"/><circle class="chart-gap-veto" cx="131.4" cy="179.5" r="4"/><circle class="chart-gap-veto" cx="151.6" cy="157.9" r="4"/><circle class="chart-gap-veto" cx="169.1" cy="149.7" r="4"/><circle class="chart-veto" cx="303.3" cy="66.0" r="4"/><circle class="chart-veto" cx="352.5" cy="46.6" r="4"/><circle class="chart-veto" cx="300.3" cy="66.1" r="4"/><circle class="chart-veto" cx="352.2" cy="47.2" r="4"/><text class="chart-label" x="94.7" y="218.2" text-anchor="start">Made-up words only</text><text class="chart-label" x="247.1" y="109.4" text-anchor="start">Margin 0</text><text class="chart-label" x="296.9" y="55.4" text-anchor="end">Tight</text><text class="chart-label" x="373.8" y="28.5" text-anchor="end">Medium</text><text class="chart-label" x="359.8" y="68.8" text-anchor="start">Vetoes</text><text class="chart-label" x="207.0" y="166.4" text-anchor="start">Vetoes in the gap</text></svg><figcaption>Figure 2. Errors marked against false alarms on the validation half. The line is the shipped marker at margins from 0 to 2; the dashed line crosses the gap to marking only made-up words. Filled points are the four vetoes; hollow points are the best vetoes inside the gap.</figcaption></figure>

<div class="table-scroll" role="region" aria-label="Veto against the shipped curve" tabindex="0">

| Change | False alarms | Errors marked | Outcome |
|---|---|---|---|
| Short abbreviation list, against the default level | −0.08 (−0.13 to −0.05) | −0.14 (−0.26 to −0.06) | More research |
| Audiobook veto on the default level | +0.01 (+0.004 to +0.02) | +0.11 (+0.01 to +0.19) | Drop |
| Audiobook veto on similar sounds | −0.01 (−0.05 to +0.03) | +0.21 (−0.03 to +0.45) | Drop |
| Conversational veto on the default level | −0.01 (−0.02 to +0.005) | +0.09 (+0.01 to +0.19) | More research |
| Conversational veto on similar sounds | −0.01 (−0.05 to +0.02) | +0.13 (−0.12 to +0.37) | Drop |

</div>

Differences are in percentage points on the validation half, with 95% intervals, against the shipped marker at the matched margin. The conversational figures come from a second scoring, after we found and fixed a bug that split every contraction in the meeting transcripts; the audiobook figures did not change. Only one veto beat the shipped rules: the conversational model on the default level marked 0.09 points more errors, about 1 in 1,100, with no more false alarms, and did not make the read speech worse. That is too small for anyone to notice, and the model's memory and speed on the phone were not measured, so it needs more research rather than adoption. The other vetoes sit on the curve, so each gives what a different margin already gives; the audiobook veto on the default level gained errors marked but also had more false alarms, and the conversational veto on similar sounds made the read speech worse. Inside the gap, the vetoes sit close to the straight line between made-up words only and margin 0, so they offer new settings rather than better ones. Our reading, not tested directly, is that the context score adds little that the engine's own scores do not already carry. The other three vetoes are dropped.

The short abbreviation list, 34 entries such as TV, UK, Mr, NHS and covid, removed false alarms mainly on "TV", "covid", "etc" and "Mr", but some of the marks it removed were on real errors, so it needs more research. It leaves the read speech unchanged.

## 7. Limitations

- **One phone, one session per corpus.** Speed was measured on a OnePlus 13 while charging, and the long conversational run was slower than the read-speech run for reasons we did not separate.
- **Accents.** VCTK gives 1 to 4 speakers per accent, and EdAcc 2 to 17 conversations per accent family, so per-accent results are indicative only.
- **Language models on a laptop.** The accuracy of the language models was measured on a laptop using the phone's transcripts, and only speed and memory on the phone; a phone build would need its own check.
- **Settings tuned on one development set.** All language model settings were tuned on 1,000 development segments. Results on those segments are optimistic; the held-out results in Section 5.4 are not.

## 8. Conclusion

Marking catches about 3 in 10 errors in conversation, with 7 in 10 marks on real errors. A language model small enough to ship can make a small, real improvement by rescoring the engine's own hypotheses, but not yet without breaking too many correct messages; limiting it to marked words prevents most of that harm, but leaves too little gain. Prompting a model to choose or to rewrite made things worse every time. Using sentence context to clear marks on words that read correctly removes some unneeded marks but also some needed ones, and on new data only one version is a better trade than simply marking less with the shipped rules, by too little to notice.

## Thanks

This work stands on other people's open work: SCOWL and VarCon by Kevin Atkinson, the CMU Pronouncing Dictionary, the Edinburgh International Accents of English Corpus (CC BY-SA 4.0), llama.cpp, and the authors of the SmolLM, SmolLM2, Pythia, Minueza and Monad models. Thank you to everyone who builds and shares them.

## Data and code

The test harness, scripts and raw results are in Deaftly's source repository, so every figure here can be recomputed.
