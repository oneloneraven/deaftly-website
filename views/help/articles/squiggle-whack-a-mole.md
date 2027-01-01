---
title: "Building Transcribe, Part II: Squiggle Whack-a-mole"
description: "What we tried to catch and correct Transcribe's mistakes: marking words that may be wrong, suggestions, very small language models, sentence context, grammar rules and a model of our own."
author: "Nix Crabtree, Founder"
---

# Building Transcribe, Part&nbsp;II: Squiggle Whack-a-mole

By {{ author }}. January 2027.

## 1. Introduction

[Part I](/help/articles/engine-and-model/) was about choosing the speech engine and model behind Transcribe. Once it was in the app, G (my deaf collaborator) and I started real-world testing on our phones, and one word sparked a conversation that made me realise there was more we needed to do. Transcribe had written "book" as "bouque".

As a hearing person, I can sound "bouque" out and phonetically it's obvious. G pointed out that a deaf reader often can't, and that a familiar wrong word, like "boat", is actually easier to work out from context. An invented word is a dead end, and nothing on screen told the reader which words might be wrong. So the question we needed to answer was: can the app tell which words it might have got wrong, and offer alternatives?

The obvious answer seemed to be passing the sentence to a small on-device large language model (LLM) and asking it to work out the right word from the context. We tried four of the smaller ones on 15 messages of our own. None of them left us with fewer mistakes than we started with, and one just repeated our instructions back to us. This was surprising and disappointing in equal measures. I really thought this would be the easiest fix, but then it occurred to me that Word was putting squiggles under my words back in 2007, long before LLMs became fashionable. Maybe there was a more straightforward solution?

So we went back and did it properly: five ways of using a very small language model, a check on whether each word makes sense in its sentence, grammar rules, and finally a model of our own. Every time we knocked one mistake on the head, another popped up somewhere else, hence the title. Most of it didn't work. One thing did, it's tiny (433 KB), and it's in the app now.

If you're interested in the deep technical details, read on. The rest of this article is a research paper that describes what we tried, how we built it, what happened, and what we decided.

## Abstract

Transcribe can underline words it may have misheard, suggest alternatives and correct some mistakes itself. This paper reports how each of those was built and tested, and what was tried and not adopted. On 9,786 segments of conversational speech, marking at its default level catches 27.6% of misheard words while marking 2.0% of correct ones, and 75% of its marks are on real errors. Of five ways of using a language model of 150 MB or less, only rescoring the engine's own guesses improved the text. The best version removed 3.2% of everyday errors in conversation, but turned 1.3% of messages from right to wrong and needed 212 MB of memory, so it did not meet the bar we set before testing. Asking a model to choose between guesses, or to rewrite the message, made the text worse or left it no better in every version we tried. Sentence context and hand-written grammar rules, as tested, were not good enough to add. A small model of our own, trained on the engine's real mistakes, changed 421 of the 9,786 segments, leaving 280 with fewer errors and 65 with more. The gain is small, but it meets the limits we set for harm, size and speed, and it's the one we shipped.

<figure class="diagram"><svg viewBox="0 0 440 650" role="img" aria-labelledby="figure-1-title figure-1-desc"><title id="figure-1-title">Everything we tried, and what is in the app</title><desc id="figure-1-desc">Three groups. Changing the text: language models and grammar rules were not added; our own small model is in the app. Marking: made-up words and disagreeing guesses are in the app; words that sound like a phrase were dropped; surprise to a language model and sentence context were not added. Alternatives: the engine's guesses, then sound-alikes, are in the app; reordering them with a language model made them worse.</desc><defs><marker id="figure-1-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="diagram-head" d="M2 1L8 5L2 9"/></marker></defs><rect class="diagram-box" x="10" y="10" width="130" height="176" rx="10"/><text class="diagram-title" x="75" y="98" text-anchor="middle" dominant-baseline="central">The text</text><path class="diagram-line" d="M140 36H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 98H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 160H166" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="10" y="206" width="130" height="300" rx="10"/><text class="diagram-title" x="75" y="356" text-anchor="middle" dominant-baseline="central">Marking</text><path class="diagram-line" d="M140 232H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 294H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 356H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 418H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 480H166" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="10" y="526" width="130" height="114" rx="10"/><text class="diagram-title" x="75" y="583" text-anchor="middle" dominant-baseline="central">Alternatives</text><path class="diagram-line" d="M140 552H166" marker-end="url(#figure-1-arrow)"/><path class="diagram-line" d="M140 614H166" marker-end="url(#figure-1-arrow)"/><rect class="diagram-box" x="170" y="10" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="29" text-anchor="middle" dominant-baseline="central">Language models</text><text class="diagram-sub" x="300" y="47" text-anchor="middle" dominant-baseline="central">Section 5: not added</text><rect class="diagram-box" x="170" y="72" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="91" text-anchor="middle" dominant-baseline="central">Grammar rules</text><text class="diagram-sub" x="300" y="109" text-anchor="middle" dominant-baseline="central">Section 7: not added</text><rect class="diagram-engine" x="170" y="134" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="153" text-anchor="middle" dominant-baseline="central">Our own small model</text><text class="diagram-sub" x="300" y="171" text-anchor="middle" dominant-baseline="central">Section 8: in the app</text><rect class="diagram-engine" x="170" y="206" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="225" text-anchor="middle" dominant-baseline="central">Made-up words</text><text class="diagram-sub" x="300" y="243" text-anchor="middle" dominant-baseline="central">Section 3: in the app</text><rect class="diagram-engine" x="170" y="268" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="287" text-anchor="middle" dominant-baseline="central">Disagreeing guesses</text><text class="diagram-sub" x="300" y="305" text-anchor="middle" dominant-baseline="central">Section 3: in the app</text><rect class="diagram-box" x="170" y="330" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="349" text-anchor="middle" dominant-baseline="central">Words that sound like a phrase</text><text class="diagram-sub" x="300" y="367" text-anchor="middle" dominant-baseline="central">Section 3.4: dropped</text><rect class="diagram-box" x="170" y="392" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="411" text-anchor="middle" dominant-baseline="central">Surprise to a language model</text><text class="diagram-sub" x="300" y="429" text-anchor="middle" dominant-baseline="central">Section 5: not added</text><rect class="diagram-box" x="170" y="454" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="473" text-anchor="middle" dominant-baseline="central">Sentence context</text><text class="diagram-sub" x="300" y="491" text-anchor="middle" dominant-baseline="central">Section 6: not added</text><rect class="diagram-engine" x="170" y="526" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="545" text-anchor="middle" dominant-baseline="central">Guesses, then sound-alikes</text><text class="diagram-sub" x="300" y="563" text-anchor="middle" dominant-baseline="central">Section 4: in the app</text><rect class="diagram-box" x="170" y="588" width="260" height="52" rx="10"/><text class="diagram-title" x="300" y="607" text-anchor="middle" dominant-baseline="central">Reordered by a language model</text><text class="diagram-sub" x="300" y="625" text-anchor="middle" dominant-baseline="central">Section 5: made them worse</text></svg><figcaption>Figure 1. Everything we tried, grouped by what it changes. The highlighted ones are in the app.</figcaption></figure>

## 2. Method

The test recordings, the phone runs, scoring and statistics are described in [Part I, Section 3](/help/articles/engine-and-model/). In short: **read speech** is 819 clips of people reading sentences aloud, most with background noise added, and **conversation** is 9,786 segments from video calls between friends that we never used to choose a setting.

### 2.1 Two runs

Part I explains a mistake in our first test run: it fed each clip from its very first sample, so the engine lost opening words that it should have caught. Half a second of silence before each clip fixed it. Some of the experiments in this part were done before we knew that, so we have repeated the ones that matter most:

- **Repeated on the corrected run:** marking and suggestions (Sections 3 and 4), the best language models (Sections 5.4 and 5.6) and our own model (Section 8).
- **Still from the first run:** the language model approaches that failed clearly (Section 5.3), sentence context (Section 6) and grammar rules (Section 7). Each compares a change with the shipped app on the same recordings, so the comparison is fair, but the error rates are a little higher than they should be.

### 2.2 Harm and fix rates

For a correction method we also report the **harm rate**, the share of messages that were exactly right before and are wrong after, and the **fix rate**, the share that were wrong before and exactly right after. A method that fixes two messages and breaks one is not acceptable to a reader who can't check the audio.

### 2.3 Decision rules

These were written down before the language model experiments in Section 5 began. A language model is worth adding only if, on recordings it has never seen, it:

- reduces everyday word error rate (WER, defined in [Part I, Section 3.3](/help/articles/engine-and-model/)) by at least 5% of its value, with the 95% interval of the difference entirely below zero;
- harms at most 0.5% of messages;
- adds at most 300 ms per message at the 95th percentile on the phone, uses a model file of 150 MB or less, and adds at most 200 MB of memory.

The other experiments had their own rules, also written down first. They're given with each one.

## 3. Marking words that may be wrong

### 3.1 How it was built

**Words that are not words.** A word the engine invents, like "bouque", isn't in a dictionary. So the app checks each word against a list: SCOWL, a long-standing open English word list by Kevin Atkinson that also grades how common each word is, plus a short list of our own for newer and everyday words that SCOWL leaves out.

**Disagreement between guesses.** The engine keeps several guesses at what was said, called hypotheses, each with a score. If one scoring close to the best has a different word in some position, that word is worth checking. How close is close enough is a trade: a wider margin catches more errors and marks more correct words.

**Two decoders.** The guesses come from a method called beam search. With beam search writing the text, the engine often failed to end a message: in 40 of the 819 read-speech clips no message appeared even after 3 seconds of silence, against 1 with greedy search, which only keeps its best guess. Many messages also gained a word nobody said. We traced this to how sherpa-ncnn's beam search merges hypotheses and ranks them in silence. Rather than patch the engine, the app runs the speech model once and feeds its output to both: greedy search writes the text and ends messages, and beam search supplies the guesses. On the 819 clips every message was identical to greedy search alone, and processing a second of audio went from 0.100 to 0.121 seconds.

**Spelling.** The speech model writes American spellings, so the app converts them to match the phone's English using VarCon, a companion list to SCOWL. Only spelling changes, never vocabulary, and a word changes only if every entry for it agrees, so pairs that depend on meaning, like check and cheque, are left as heard.

### 3.2 How well it works

<div class="table-scroll" role="region" aria-label="Marking performance" tabindex="0">

| Level | Read speech: errors marked | Read speech: correct words marked | Conversation: errors marked | Conversation: correct words marked | Conversation: marks that are on errors |
|---|---|---|---|---|---|
| Made-up words | 7.7% | 0.0% | 6.5% | 0.1% | 90% |
| Very similar sounds (default) | 26.5% | 1.9% | 27.6% | 2.0% | 75% |
| Similar sounds too | 40.6% | 3.6% | 31.2% | 2.6% | 71% |

</div>

"Errors marked" is the share of wrong words in the transcript that carry a mark. These figures come from the recordings above, run through the app's current code, including correction, capitals and our own word list.

In read speech few words are wrong, so most marks fall on correct words: 36% of marks at the default level are on errors. In conversation, where errors are far more common, three in four marks are on real errors. Marking made-up words is the most precise and catches the fewest errors, because most errors are real words in the wrong place. So "bouque" gets caught, and "book" heard as "boat" might not be.

Marking runs once a message ends. It took a median of 2.6 ms per message in conversation, but 0.8 seconds at the 95th percentile and 3.9 seconds at worst. That delay is long enough to notice and we haven't fixed it yet.

### 3.3 Marks that shouldn't be there

The first version marked plenty of words that were perfectly fine. "TV", "UK", "maths" and "covid" all got a squiggle, because we had left out SCOWL's abbreviations, and names appeared in lower case ("london"). The app now puts capitals on names and abbreviations, joins spelled-out initialisms ("g c h q" becomes "GCHQ"), and has 611 words of our own added to the list, such as "TikTok" and "app". On nearly 300,000 transcribed words, those 611 cut the correct words marked as made up from 417 to 262, a fall of 37%. They also unmarked 48 words that really were wrong, out of 3,211.

Some are still marked when they shouldn't be. Regional words and less common names are the main ones left to do.

### 3.4 An idea we dropped

Marking can't see a real word that replaced a phrase, such as "I need to book a table" heard as "Anita book a table". We tested an idea to find rare words that sound like a sequence of two or three common words, using the CMU Pronouncing Dictionary, and to rank the candidate phrases with a word-sequence language model published with LibriSpeech, a collection of audiobook recordings.

Finding the phrases worked: for "anita" it found "I need a" and "I need to". But the phrase error is rare. In an early test on 9,228 conversational segments there were 1,931 errors on rare words, of which 49 were a phrase heard as one word, and between 20 and 23 remain once contractions and compound words are set aside, depending on how those are counted: about 1 in every 6,500 to 7,500 words spoken. The most generous setting offered the right phrase 17 times while marking 2,146 correct words.

**Result:** we dropped it.

## 4. Suggestions for marked words

Tapping a marked word shows up to three alternatives: the engine's own guesses first, then words that sound alike. To see how good they are, we took every marked word that had replaced exactly one other word.

- **Read speech:** the first suggestion was the right word for 29 of 54, and one of the three was right for 32.
- **Conversation:** the first was right for 19.3%, and one of the three for 22.1%.

So in conversation, roughly four times out of five the right word isn't there. Better ordering can't fix that. In the first run we looked at the app's full list of candidates, up to 20 deep, and the right word was anywhere in it for only 18% of marked words, against 16% already in the top three. The engine can't suggest a word it never considered.

## 5. Can a very small language model correct the text?

A language model predicts how likely a sequence of words is. A transcript that reads oddly to a language model may be wrong, and of several guesses, the one it finds most likely may be right. Our first go at this, the 15 messages in the introduction, used four models from 386 MB to 1.8 GB. It wasn't a fair test: no stop sequence, no worked examples, no context and a single prompt. This section is the proper version, limited to models of 150 MB or less, which could ship inside the app.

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
- **D, rewriting.** An instruction-tuned model is asked to write the corrected message, with 0, 3 or 8 worked examples from the tuning recordings, with and without context. Optionally, a guard keeps the original if the rewrite changes more than 1, 2 or 3 words.
- **E, marking by surprise.** A word is marked when the language model finds it very unlikely, alone or added to the default marking.

All tuning used conversation that isn't in our results: 1,000 segments for A, B and E, and 400 of those for C and D. An approach went on to the recordings in our results only if it improved the tuning ones.

### 5.3 Results on the tuning recordings

These are from the first run.

**C and D made things worse in every configuration.** Across the four instruction-tuned models, ten prompt variants and the guards, none reduced everyday WER. SmolLM-135M and Minueza nearly always chose option 1, which is the shown text, so changed almost nothing. SmolLM2-135M-Instruct chose differently and was worse: everyday WER rose by 3% to 7%, and 3% to 6.5% of correct messages were made wrong. Rewriting without a guard multiplied the error rate by two to three and a half for SmolLM2 and by four to six for the others: the models copied the worked examples, repeated phrases, and added or dropped words. With a guard of one word, rewriting changed so little that it did almost nothing, and where it changed anything it made more messages worse than better.

**E did not beat existing marking.** At every threshold, surprise alone or added to the default level was dominated by the existing "similar sounds" level, which marks 32% of errors with 69% of its marks on errors.

**B had almost nothing to work with.** The right word was anywhere in the app's 20 candidates for only 18% of marked words, against 16% already in the top three. No model's ordering improved on the app's own.

**A improved accuracy.** With context, the best settings for SmolLM2-135M and SmolLM2-135M-Instruct were λ = 0.5 and β = 0, reducing everyday WER on the 1,000 tuning segments from 26.2% to 25.1%. Those two went on to the next round, with the trigram model as a reference. We also tried a confidence gate that keeps the shown text unless a hypothesis beats it by a margin; it reduced the gain to under 1%, because the shown text was one of the beam's hypotheses for only 594 of 969 messages.

### 5.4 Rescoring on recordings it had never seen

We chose the settings again on the corrected run (λ = 1 and β = 0 for both SmolLM2 models, λ = 0.3 and β = 0 for the trigram), then scored them once.

<div class="table-scroll" role="region" aria-label="Rescoring on held-out recordings" tabindex="0">

| | Conversation: everyday WER | Change (95% interval) | Messages harmed | Read speech: everyday WER | Change (95% interval) | Messages harmed |
|---|---|---|---|---|---|---|
| The engine's own text | 23.0% | | | 4.5% | | |
| Highest engine score, no language model | 23.0% | 0.0 (−0.1 to +0.1) | 2.5% | 5.4% | +0.8 (+0.3 to +1.5) | 7.4% |
| Trigram | 22.7% | −0.4 (−0.5 to −0.3) | 1.6% | 4.8% | +0.2 (−0.1 to +0.6) | 3.1% |
| SmolLM2-135M | 22.3% | −0.7 (−0.9 to −0.6) | 1.3% | 3.9% | −0.7 (−1.3 to −0.1) | 1.1% |
| SmolLM2-135M-Instruct | 22.3% | −0.7 (−0.9 to −0.6) | 1.3% | 3.7% | −0.8 (−1.4 to −0.3) | 1.0% |

</div>

Changes are in percentage points, compared with the engine's own text before our correction model (Section 8) touches it.

- **The language model does the work, not the beam.** Taking the guess with the highest engine score changes nothing in conversation, and makes read speech worse.
- **A small neural model beats a table of word sequences.** SmolLM2-135M-Instruct was ahead of the trigram by 0.4 points in conversation and 1.1 on read speech, and both intervals exclude zero.
- **The gain is real but not big enough.** In conversation it removed 3.2% of everyday errors, against the 5% we'd asked for. On read speech it removed 18%, but read speech isn't what Transcribe is for.
- **It breaks correct messages.** In conversation, about 1 message in 75 was right before and wrong after. Our limit was 1 in 200. "It sounds really grim" became "it sounds really great", which is exactly the kind of mistake a reader can't spot.

Both models chose the highest λ we tried, so a higher one might do a little better. We haven't tested that.

### 5.5 Speed and memory on the phone

We built llama.cpp for the phone and measured how fast SmolLM2-135M-Instruct reads text, which is all rescoring needs. Rescoring a message means reading the context and each distinct hypothesis: a median of 57 word pieces, and 219 at the 95th percentile.

<div class="table-scroll" role="region" aria-label="Language model speed on the phone" tabindex="0">

| SmolLM2-135M-Instruct on the OnePlus 13, 2 threads | 8-bit | 4-bit |
|---|---|---|
| Word pieces per second, reading 256 | about 1,420 | about 330 |
| Time for 256 word pieces | about 0.18 s | about 0.77 s |
| Peak memory | 212 MB | not measured |

</div>

The 4-bit file is smaller but four times slower on this phone. The 8-bit model would add about 0.18 seconds to a long message, within our 0.3 second limit, but 212 MB of memory, over our 200 MB limit, on top of the 285 to 432 MB the app already peaks at while transcribing.

### 5.6 Reducing harm

We also tested whether rescoring could be made to harm fewer messages:

- **Margin:** replace the text only if the best guess beats it by more than a set amount.
- **Marked words only:** replace the text only if every word that changes is one the app already marks, at the default level or the broader one.
- **Suggestion order:** never change the text, and use the model to order the alternatives offered when a marked word is tapped.

For the first two, we chose the setting with the lowest error rate that harmed at most 0.5% of messages on the tuning recordings, then ran it once on the 9,786 conversational segments.

<div class="table-scroll" role="region" aria-label="Rescoring variants on held-out conversation" tabindex="0">

| SmolLM2-135M-Instruct, 8-bit | Everyday WER | Change (95% interval) | Everyday errors removed | Messages harmed |
|---|---|---|---|---|
| The engine's own text | 23.03% | | | |
| Rescoring, no restriction (Section 5.4) | 22.29% | −0.74 (−0.86 to −0.62) | 3.2% | 1.33% |
| With a margin | 22.89% | −0.14 (−0.18 to −0.11) | 0.6% | 0.18% |
| Only marked words, default level | 22.55% | −0.48 (−0.57 to −0.38) | 2.1% | 0.32% |
| Only marked words, broader level | 22.52% | −0.51 (−0.61 to −0.41) | 2.2% | 0.36% |

</div>

All three stayed within our limit on harm, and keeping to marked words held on to about two thirds of the gain. That's still less than half of the 5% we'd asked for. Ordering the suggestions with the model made them worse: in the first run, tapping the first alternative fixed the message for 22.0% of marks, against 25.3% with the app's own order.

### 5.7 Verdict

A very small language model can improve the text, but only by scoring the engine's own guesses, never by writing its own. In conversation the best version removes 3.2% of everyday errors and breaks too many messages that were right. The careful versions break few enough, but remove about 2%. For that, the app would grow by 145 MB, doubling what the speech model already takes, and need 212 MB more memory while it's running.

**Result:** we didn't add it.

## 6. Can sentence context make marking more accurate?

This is the other half of the 2007 idea. Both marking rules in Section 3 judge a word by the engine's uncertainty alone. Neither asks whether the word makes sense where it is, which is what a word processor's grammar checker does. The errors suggest this matters. Section 6 uses a second set of video calls, split into a development half for choosing settings and a test half for the results. In the development half, 45% of errors are real words in the wrong place, such as "they" heard as "the" or "in" heard as "and", and the default level marks only 23% of them. Of the 411 marks on correct words, 360 come from disagreement between hypotheses, mostly on short everyday words: a correct "the" can be marked because the engine was unsure, although the sentence around it leaves no doubt.

This experiment, on the first run, tested whether a model of sentence context can remove marks that are not needed and add marks that are. It was exploratory: each change ends as adopt, more research or drop. The plan, including those rules, was fixed before anything was scored.

### 6.1 Method

We reimplemented the app's marking code on a laptop and checked that it reproduced every mark the phone made: 1,494 messages in the development half, 4,254 in the test half and 818 in the read speech.

A word's **context score** is the average log-probability, under a word trigram model, of the three-word windows that contain it. The model is the pruned trigram released with LibriSpeech, built from audiobook text, with 200,003 words, 2.45 million word pairs and 1.13 million triples, 34 MB compressed. It is a table of counts, not a neural network, and cannot generate text.

Three changes were tested, alone and together:

- **Abbreviations.** SCOWL's abbreviation lists, up to level 60, are added to the word list. At the time the app still marked "TV", "UK" and "covid" as made-up words.
- **Context veto.** A mark made only by disagreement is removed when the shown word fits its context, meaning its context score is above a threshold, and no alternative in its menu fits about as well, meaning the shown word's score beats every alternative's by a margin. Each of the two tests was also run alone.
- **Confusion sets.** From the development half, we listed pairs of real words where one was heard as the other at least a set number of times. An unmarked word with such a partner is marked when the partner fits the context better by a margin.

Two measures were used: **false alarms**, correct words marked as a share of correct words, and **errors marked**, wrong words marked as a share of wrong words. Thresholds were chosen on the development half: for the veto, the fewest false alarms while losing at most 1 point of errors marked; for confusion sets, the most errors marked while adding at most 0.2 points of false alarms. The test half and the read speech were then scored once. A change is adopted if it improves one measure, with the 95% interval of the difference clear of zero, without worsening the other or the read speech, at an acceptable cost. It is dropped if it improves neither.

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

**Result:** every change improved one measure and worsened the other, which our rules class as needing more research. We adopted none of them.

### 6.3 What the results show

Each change moves marking along a trade-off: fewer marks mean fewer false alarms but also fewer errors marked. The shipped levels give a reference. Going from made-up words to the default level, each extra point of false alarms brings 10.4 points of errors marked; from the default level to similar sounds, 5.8 points. The veto gives up 7.1 points of errors marked for each point of false alarms it removes, less than the 10.4 points lost by moving down the shipped levels, so it appeared to be a better trade than simply marking less. Section 6.4 tests this against the measured curve and finds it is not. Confusion sets gain only 3.4 points of errors marked per point of false alarms added, a worse trade than choosing the similar sounds level. These comparisons were not planned before scoring, and the shipped levels give only two points on the curve, between which we interpolated.

The veto removes the marks it was designed for. In the development half it cleared the marks in "I know one thing", "that makes me sad" and "once or twice a week", whose alternatives (things, think, tying; them, him, my; weeks, age, ago) fit worse. But it also cleared marks on real errors whose shown word happens to read well. The abbreviation change removed 84 marks in the test half: correct removals on "TV" and "covid", but also marks on fragments such as "sci" and "da" that SCOWL lists as abbreviations and that were wrong. A short list of real abbreviations should keep the first without the second.

On the phone, the trigram would need a compact format, and its size, memory and speed there were not measured. It was built from audiobooks, so a model of conversational text might do better. Section 6.4 measures the shipped trade-off directly, tests the veto against it with a conversational model as well as this one, and tests a short abbreviation list on new data, since the test half has now been used.

### 6.4 The veto against the measured trade-off

Section 6.3's comparison rested on two shipped levels and an audiobook model, so we tested the veto again, more strictly, on data not used before.

**Data.** The validation split of the conversational corpus, 9,786 segments and 15.3 hours from 62 speakers in 31 conversations, none of whom appear in the recordings used above, was run once through the shipped app on the same phone. The laptop marking code reproduced every one of its 9,169 messages. The earlier conversational half was used only to choose settings.

**The shipped curve.** Instead of two levels, the shipped marker was run at disagreement margins from 0 to 2 in steps of 0.05, giving a curve of false alarms against errors marked (Figure 2).

**Two models.** The audiobook trigram from Section 6.1, and a conversational trigram we built from the AMI meeting transcripts, about a million words of recorded meetings, at 6.0 MB compressed.

**The comparison.** Each veto was compared with the shipped margin that gives the same false-alarm rate on the tuning data. It counts as better only if it marks more errors on the new data, with the 95% interval clear of zero, without more false alarms, and without making the read speech worse.

The curve has a gap. Even at margin 0 the disagreement rule marks every word where an equally scored hypothesis differs, so no shipped setting lies between marking only made-up words (0.3% false alarms, 7.4% of errors marked) and margin 0 (1.5%, 24.1%). Under our first selection rule, every veto setting fell in that gap and was compared with the distant made-up-words point, which made it look 6 to 8 points better. We changed the rule before scoring the new data: settings were chosen only where the curve is measured, and the best settings inside the gap are reported separately.

<figure class="diagram"><svg viewBox="0 0 440 320" role="img" aria-labelledby="figure-2-title figure-2-desc"><title id="figure-2-title">Errors marked against false alarms on the validation split</title><desc id="figure-2-desc">The shipped marker at disagreement margins from 0 to 2 forms a rising curve from 1.5% false alarms and 24% errors marked to 2.6% and 31%. Made-up words only sits at 0.3% and 7%, with no shipped setting between it and margin 0. The four vetoes chosen on tuning data sit on the curve. The four vetoes chosen inside the gap sit close to the straight line between made-up words only and margin 0.</desc><path class="chart-grid" d="M52.0 14V268"/><text class="chart-tick" x="52.0" y="286" text-anchor="middle">0%</text><path class="chart-grid" d="M176.0 14V268"/><text class="chart-tick" x="176.0" y="286" text-anchor="middle">1%</text><path class="chart-grid" d="M300.0 14V268"/><text class="chart-tick" x="300.0" y="286" text-anchor="middle">2%</text><path class="chart-grid" d="M424.0 14V268"/><text class="chart-tick" x="424.0" y="286" text-anchor="middle">3%</text><path class="chart-grid" d="M52 268.0H424"/><text class="chart-tick" x="44" y="268.0" text-anchor="end" dominant-baseline="central">0%</text><path class="chart-grid" d="M52 195.4H424"/><text class="chart-tick" x="44" y="195.4" text-anchor="end" dominant-baseline="central">10%</text><path class="chart-grid" d="M52 122.9H424"/><text class="chart-tick" x="44" y="122.9" text-anchor="end" dominant-baseline="central">20%</text><path class="chart-grid" d="M52 50.3H424"/><text class="chart-tick" x="44" y="50.3" text-anchor="end" dominant-baseline="central">30%</text><text class="chart-tick" x="238.0" y="312" text-anchor="middle">False alarms</text><text class="chart-tick" transform="rotate(-90)" x="-141.0" y="14" text-anchor="middle">Errors marked</text><path class="chart-gap" d="M86.7 214.2L239.1 93.4"/><polyline class="chart-curve" points="239.1,93.4 245.3,91.1 250.0,89.2 253.5,86.7 258.1,85.4 260.9,84.3 263.3,83.2 266.3,82.0 268.1,80.9 270.9,79.7 274.0,78.7 276.3,77.0 279.5,76.0 283.1,74.7 286.3,73.6 289.7,72.4 292.2,70.8 295.7,69.3 298.4,68.2 301.5,66.8 304.9,65.4 309.4,63.9 314.1,62.5 316.3,61.1 319.6,60.2 323.7,58.6 326.6,57.0 329.7,54.9 333.1,53.6 336.9,52.3 341.6,51.4 345.0,50.2 350.2,49.1 353.8,48.1 357.6,46.8 360.9,45.7 365.4,44.5 368.7,43.9 372.2,42.8 376.1,41.4 379.8,40.5"/><circle class="chart-shipped" cx="86.7" cy="214.2" r="4"/><circle class="chart-shipped" cx="239.1" cy="93.4" r="4"/><circle class="chart-shipped" cx="304.9" cy="65.4" r="4"/><circle class="chart-shipped" cx="379.8" cy="40.5" r="4"/><circle class="chart-gap-veto" cx="122.4" cy="184.8" r="4"/><circle class="chart-gap-veto" cx="131.4" cy="179.5" r="4"/><circle class="chart-gap-veto" cx="151.6" cy="157.9" r="4"/><circle class="chart-gap-veto" cx="169.1" cy="149.7" r="4"/><circle class="chart-veto" cx="303.3" cy="66.0" r="4"/><circle class="chart-veto" cx="352.5" cy="46.6" r="4"/><circle class="chart-veto" cx="300.3" cy="66.1" r="4"/><circle class="chart-veto" cx="352.2" cy="47.2" r="4"/><text class="chart-label" x="94.7" y="218.2" text-anchor="start">Made-up words only</text><text class="chart-label" x="247.1" y="109.4" text-anchor="start">Margin 0</text><text class="chart-label" x="296.9" y="55.4" text-anchor="end">Tight</text><text class="chart-label" x="373.8" y="28.5" text-anchor="end">Medium</text><text class="chart-label" x="359.8" y="68.8" text-anchor="start">Vetoes</text><text class="chart-label" x="207.0" y="166.4" text-anchor="start">Vetoes in the gap</text></svg><figcaption>Figure 2. Errors marked against false alarms on the validation split. The line is the shipped marker at margins from 0 to 2; the dashed line crosses the gap to marking only made-up words. Filled points are the four vetoes; hollow points are the best vetoes inside the gap.</figcaption></figure>

<div class="table-scroll" role="region" aria-label="Veto against the shipped curve" tabindex="0">

| Change | False alarms | Errors marked | Outcome |
|---|---|---|---|
| Short abbreviation list, against the default level | −0.08 (−0.13 to −0.05) | −0.14 (−0.26 to −0.06) | More research |
| Audiobook veto on the default level | +0.01 (+0.004 to +0.02) | +0.11 (+0.01 to +0.19) | Drop |
| Audiobook veto on similar sounds | −0.01 (−0.05 to +0.03) | +0.21 (−0.03 to +0.45) | Drop |
| Conversational veto on the default level | −0.01 (−0.02 to +0.005) | +0.09 (+0.01 to +0.19) | More research |
| Conversational veto on similar sounds | −0.01 (−0.05 to +0.02) | +0.13 (−0.12 to +0.37) | Drop |

</div>

Differences are in percentage points on the validation split, with 95% intervals, against the shipped marker at the matched margin. The conversational figures come from a second scoring, after we found and fixed a bug that split every contraction in the meeting transcripts; the audiobook figures did not change. Only one veto beat the shipped rules: the conversational model on the default level marked 0.09 points more errors, about 1 in 1,100, with no more false alarms, and did not make the read speech worse. That is too small for anyone to notice, and the model's memory and speed on the phone were not measured, so it needs more research rather than adoption. The other vetoes sit on the curve, so each gives what a different margin already gives; the audiobook veto on the default level gained errors marked but also had more false alarms, and the conversational veto on similar sounds made the read speech worse. Inside the gap, the vetoes sit close to the straight line between made-up words only and margin 0, so they offer new settings rather than better ones. Our reading, which we haven't tested directly, is that the context score adds little that the engine's own scores do not already carry. The other three vetoes are dropped.

The short abbreviation list, 34 entries such as TV, UK, Mr, NHS and covid, removed false alarms mainly on "TV", "covid", "etc" and "Mr", but some of the marks it removed were on real errors, so our rules class it as needing more research too. It leaves the read speech unchanged. The app has since gained its own list of newer and everyday words, which deals with the same problem (Section 3.3).

**Result:** we didn't add sentence context to marking.

## 7. Can grammar rules find the mistakes?

This is the closest we came to the 2007 idea: a grammar checker doesn't need a large model, it needs rules. We tested eight sets of hand-written rules, including articles ("a" and "an"), verb forms, agreement, missing possessives, easily confused words ("there" and "their") and the capitals of names, and [LanguageTool](https://languagetool.org), an open-source grammar checker, for comparison. Each fix was applied to the transcript and the result compared with what was said, on the 9,786 conversational segments from the first run.

<div class="table-scroll" role="region" aria-label="Grammar rule results" tabindex="0">

| Rules | Segments changed | Better | Worse | Errors added or removed |
|---|---|---|---|---|
| Articles | 19 | 5 | 4 | 1 removed |
| Verb forms | 35 | 5 | 21 | 16 added |
| Ordinary words used as verbs | 65 | 1 | 35 | 34 added |
| Easily confused words | 8 | 1 | 5 | 8 added |
| LanguageTool, grammar rules only | 1,138 | 74 | 724 | 1,098 added |
| LanguageTool, default British English | 3,750 | 165 | 1,394 | 2,225 added |

</div>

LanguageTool isn't a bad tool, it was just the wrong job for it. It expects punctuation, which the engine doesn't write, and about 1,400 of its 2,225 added errors come from tidying up repeated words that the speaker really did repeat. We did find the reasons rules struggle here:

- **The engine garbles several words at once.** "Your childhood friends" came out as "your toad it friends". No one-word fix can repair that.
- **The grammar breaks next to the mistake, not at it.** In "your toad it friends" the rule changed "friends", which was right.
- **People don't speak in perfect grammar.** When someone says "a upstairs flat", correcting it moves the transcript away from what they said.
- **A rule can't hear.** It offers one fix, whatever the engine heard. The engine's own guesses sometimes hold the right word, and these rules never looked at them.

**Result:** we didn't add them. That verdict covers these rules and this set-up, not grammar checking in general. The last point is what led to the next section.

## 8. A model of our own

### 8.1 The idea

Everything so far pointed the same way. The engine's own guesses often hold the right word, general language models change too much, and rules don't know what was heard. So we trained a small model to answer one question: given this text and this other guess, will making this change remove an error?

### 8.2 How we built it

**What it looks at.** For each message, the model takes every place where one of the engine's guesses differs from the text, by up to three words. Each difference is a possible change. It can only choose between things the engine thought it heard, so it can't invent anything.

**What it knows.** Each possible change is described by 31 numbers: how many of the guesses agree on it, how close their scores are, whether the words are marked, where in the message it is, and how likely the words are before and after according to a word trigram model (a table of how often three words follow each other) that we built from meeting transcripts.

**What it learned from.** We ran two collections of recordings through the app on a phone: 4,508 segments of video calls, and 12,917 segments of recorded meetings from the AMI corpus. For every possible change we worked out whether it would have removed an error or added one. The model is a set of 200 small decision trees trained on those answers. None of the 9,786 segments we report on were used.

**When it acts.** It makes a change only when it puts the chance of removing an error at 0.625 or more. We chose that number on the training conversations, keeping to the limits on harm in Section 8.3.

We dropped what didn't earn its place. Parts of speech, sound similarity and the grammar rules from Section 7 added nothing once the word table was there, and training on made-up grammar mistakes made it worse.

### 8.3 How well it works

The rules for shipping it were also set first: fewer errors with the 95% interval entirely below zero, at most 1% of segments made worse and at most half as many as were made better, no harm to read speech, under 5 MB, and under 20 ms a message.

<div class="table-scroll" role="region" aria-label="Results for our own correction model" tabindex="0">

| | Conversation | Read speech |
|---|---|---|
| WER before | 23.6% | 4.5% |
| WER after | 23.4% | 4.5% |
| Segments changed | 421 | 1 |
| Better | 280 | 1 |
| Worse | 65 | 0 |
| Errors removed, net | 266 | 2 |

</div>

The interval for conversation is −0.22 to −0.14 points. The model files total 433 KB, against 145 MB for the language model in Section 5, and correcting a message takes a median of 0.7 ms on the phone and 6.1 ms at most.

One it got right: "so see her a memory of that" became "so if you have a memory of that", where the speaker said "you have a memory of that". One it got wrong: "do you have a new beat" became "do you have a new you are a beat", where the speaker said "a new destination".

By the 5% rule in Section 5, our own model wouldn't have passed either: it removes only 0.8% of everyday errors, fewer than the careful language model versions. But it costs almost nothing to carry. It adds 433 KB instead of 145 MB, and turns 0.06% of messages from right to wrong instead of 0.32% or more. A small gain is worth having at that price, and isn't at the other.

**Result:** we shipped it.

### 8.4 Why the gain is small

It is small: about 1 error in every 130. In the first run we worked out the best that any model choosing from the same guesses could do, if it always knew which changes helped, and it was 2.75 points. Ours got 0.23 of them. Inside a message, a guess that differs from the text is often wrong too, and our limit on harm stops the model taking the chance. Letting it make 1.6% of segments worse would have roughly doubled the gain. We kept the limit.

Some of the gain is also worth less than it looks. The reference transcripts include every "yeah", "well" and repeated word, so putting one back counts as an improvement. In the first run, leaving those out halved the gain.

## 9. Limitations

- **Two runs.** Sections 5.3, 6 and 7 use the first test run, which lost some opening words (Section 2.1).
- **One phone.** The phone runs and timings are from a OnePlus 13 while charging. Marking will probably take longer on a cheaper phone.
- **Language models on a laptop.** Their accuracy was measured on a laptop using the phone's transcripts, and only speed and memory on the phone.
- **Settings tuned on one set.** The language model settings were tuned on 1,000 segments. Results on those segments are optimistic; the results in Sections 5.4 and 5.6 are on recordings that played no part in tuning.
- **Recorded conversations, not real use.** We measured marks against what was said. We haven't measured how much they help someone reading, or how people use the suggestions.

## 10. Conclusion

Marking catches more than a quarter of the errors in conversation, and three in four of its marks are on real ones. That's useful, but it leaves most mistakes unmarked, because most are ordinary words in the wrong place.

A language model small enough to ship can make a real improvement by rescoring the engine's own guesses, but either it breaks too many correct messages or the gain is too small for the size. Asking one to choose or to rewrite never helped. Sentence context and grammar rules each fixed some things and broke others. What worked was the least fashionable option: 433 KB of decision trees that only choose between things the engine already thought it heard, and only when the odds are good.

The bigger lesson is that there isn't much left to win by correcting the text afterwards. If the engine never considered the right word, nothing that comes later can put it back. To do much better the engine has to hear better, and that's where we're going next: a further part will report training a conversational model of our own once that work has results.

## Thanks

This work stands on other people's open work: SCOWL and VarCon by Kevin Atkinson, the CMU Pronouncing Dictionary, LibriSpeech, the AMI Meeting Corpus (CC BY 4.0), the Edinburgh International Accents of English Corpus (CC BY-SA 4.0), LanguageTool, llama.cpp, and the authors of the SmolLM, SmolLM2, Pythia, Minueza and Monad models. Thank you to everyone who builds and shares them.

## Data and code

The test harness, scripts and raw results are in [Deaftly's source repository](https://github.com/oneloneraven/deaftly), so most of the figures here can be recomputed.
