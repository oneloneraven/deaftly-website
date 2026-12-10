---
title: "Developing Deaftly: the research and development behind Transcribe"
description: "How Deaftly's on-device transcription engine was built. Testing speech-to-text engines, choosing a model, and marking words it may have misheard."
author: "Nix Crabtree, Founder"
---

# Transcribe in Deaftly 

Deaftly didn't originally include a speech to text (STT) transcription feature. Live Transcribe from Google is the de facto standard on Android devices and, frustrating as it can be sometimes, it is statistically very accurate. The most accurate in its class. At least, that was our assumption. 
 
Deaftly's **side by side** chat was the primary communication feature: two people use the same device to have a conversation by taking turns to type. While this is great at what it does - and relatively unique I think - G (my deaf collaborator) immediately asked if I could build transcription into the app. I was surprised because I was trying to build something new, rather than re-invent the wheel but they explained that, in their experience, hearing people are *much* more conversational if they can just *talk*. So if a hearing person could just speak and have their words appear in the chat on their side, and G could reply in turn by typing on their side, a real conversation flow could happen without having to switch constantly between Live Transcribe and a notes app.

This is the story of the five rounds of research, three open-source engines, ten speech models, 145,000 words of test speech, some interesting bugs (mostly not ours) and one abandoned idea that went into Deaftly's Transcribe feature, and what we learned along the way.

## The rule we started with

I founded [One Lone Raven](https://oneloneraven.com) on the principles of ethical, privacy-first tech, so two things were decided before we wrote a single line of code:

**Speech is turned into text on the phone.**
Our privacy-first principle means that we don't transfer or store private data (like a recording of someone else's voice and what they say to you) off of your device unless a) there is a good reason, and b) we have clear, informed consent from you. 

**We check who we buy from.** 
Our ethical tech principle means that we screen every single provider, supplier, and publisher of the tech we use and make the best decisions we can about the tech we use in and for our products. It's not always the answer we want right now but you can read more about this on our [Ethics statement](/ethics/).

That second rule immediately discounted the easy answer. Android has a speech recogniser built in, and on most phones it's Google's. The first issue is that Google is a target of the [BDS Movement](https://bdsmovement.net/no-tech-oppression-apartheid-or-genocide). The second is that we would be passing audio through Google's own process, which is black-box to us (we can't see what it does) and it has its own network access to send data off your device.

However, it is the benchmark to beat, so we included it in our testing as the baseline to compare our work against. If ours turned out to be bad in comparison, we would have to accept a compromise in order to give our users what they need. I don't think either G or I expected that we'd actually beat it.  

## Round one: three engines and a noisy café

Speech-to-text is built on two things: an engine (the framework that listens and writes), and a model (a dataset of which sounds make what words). 

The first question was the engine: is there an open-source speech engine, small enough to put inside an app you download to your device, that could be good enough for what we need?

### How we tested

'Read' speech, like audio books or podcasts, is easy to transcribe. It's typically rehearsed, read by a professional, with clean audio signals. Real life isn't. So we built a test that simulated real conditions.

**Voices** 
We took a freely available collection of read speech called the [Voice Cloning Toolkit (VCTK)](https://hdl.handle.net/10283/2950), which is published by the Centre For Speech Technology Research at the University of Edinburgh. It comprises sound recordings of 109 native English speakers with different accents, each reading around 400 sentences. From this set we selected the following:

- Speakers with English, Scottish, Irish, Northern Irish, Indian and Welsh accents*
- Up to 4 speakers per accent, 2 women and 2 men. VCTK only had 3 usable speakers with an Indian accent (1 woman and 2 men) and 1 with a Welsh accent (a woman).
- 6 sentences from each speaker, picked at random

That gave us 20 speakers and 120 recordings. Three sentences were picked twice for the same speaker, so 117 of the recordings are different: 24 each for English and Scottish accents, 23 for Northern Irish, 22 for Irish, 18 for Indian and 6 for Welsh.

*we're based in London, so these accents were the focus for this research and development phase

**Background Noise**
We took a freely available database of 16-channel environmental noise recordings called [DEMAND](https://zenodo.org/records/1227121) (Diverse Environments Multichannel Acoustic Noise Database). From this we selected three recordings of background noise representing common real-world scenarios our transcription engine would need to process: café, street, and train station. 

**The Benchmark Set**
We took each of the 120 voice recordings, overlaid each of the 3 background noise recordings at 2 different signal-to-noise ratios (5dB and 10dB), plus a clean recording. This gave us a benchmark set of 840 clips.

Running all 840 on an emulator or a phone is slow, so for most comparisons we used the 240 that matter most: the clean recordings, and the café recordings at 5dB, which is the hardest test. For assessing the potential for an engine and model, this was sufficient. Google's recogniser got all 840 on the emulator, and the open engines got all 840 on a desktop computer. Each round below says which clips it used. For each one we counted the word error rate: the share of words it got wrong (lower is better).

**The Engines and Models**

- **sherpa-ncnn**, from the k2-fsa project, with two models trained on LibriSpeech, a collection of audiobooks: a small 20-million-parameter model and a full-size one.
- **Vosk**, from Alpha Cephei, with its small and large English models.
- **Android's built-in recogniser**, Google's, in its UK and US English versions, for reference only.

### What we found

The table shows the clean clips and the café clips at 5 dB, run on an Android emulator. Café noise at 5 dB is the hardest condition we tested. We also ran every condition for the open engines on a desktop computer.

<div class="table-scroll" role="region" aria-label="Word error rate in the first round" tabindex="0">

| Engine | Clean speech | Café noise, 5 dB |
|---|---|---|
| Android built-in, UK English | 4.3% | 9.3% |
| sherpa-ncnn full model | 6.9% | 11.9% |
| sherpa-ncnn 20M model | 7.1% | 14.5% |
| Vosk small | 6.8% | 19.2% |
| Vosk large | 5.9% | not measured |

</div>

Google's recogniser was ahead in both. In café noise it got 9.3% of words wrong, against 11.9% for the best open engine. Straight out of the box, those numbers were already very close.

But on the desktop, the open engines split in an interesting way. Vosk coped better with steady traffic noise. sherpa-ncnn coped much better with loud café babble: other people talking in the background. We expected café babble to be the most common noise at a counter, so that mattered more.

sherpa-ncnn had a practical advantage too: it runs on ncnn, a small neural network library from Tencent that Deaftly already used to read text with the camera. Adding the sherpa-ncnn engine would cost about 1 MB of code. Vosk would have added 10 MB.

We had tried two models in sherpa-ncnn for this initial round of testing: one smaller (around 45MB) and one larger (around 150MB). Both had been trained only on audiobooks, read mostly by American speakers, which probably explained much of the gap to Google in noise. 

Round 1 verdict: sherpa-ncnn was our engine, but not with these models.

## Round two: a better model

### Finding one

The k2-fsa project trains models in a toolkit called icefall. One of them, from April 2023, was trained on LibriSpeech **and** GigaSpeech: about 10,000 hours of audiobooks, podcasts and YouTube. That's far more varied speech, with far more background noise, than audiobooks alone.

We tested it on a real phone this time - the OnePlus 13, a flagship devce - with the same clean and café clips:

<div class="table-scroll" role="region" aria-label="Word error rate on a phone in the second round" tabindex="0">

| Engine | Clean speech | Café noise, 5 dB |
|---|---|---|
| **sherpa-ncnn, LibriSpeech and GigaSpeech model** | **4.2%** | **6.8%** |
| Android built-in, UK English | 4.1% | 9.6% |
| sherpa-ncnn 20M model | 7.1% | 14.1% |
| Vosk small | 6.8% | 19.3% |

</div>

That was a double-take moment! We'd done it. An open model, running entirely on the phone, matched Google in clean speech and made about 30% fewer errors in café noise. On the desktop it held up across every noise type at both levels, between 4.7% and 7.0% throughout.

It was fast enough, too. The model processes a second of speech in about a tenth of a second on that phone, and words start appearing about 1.1 seconds after someone starts speaking: the same as Google's.

Along the way we found a bug in our own test harness. The Python version of the engine didn't fully clear its memory between clips, so the end of one clip leaked into the start of the next. Fixing it made the earlier desktop results for sherpa-ncnn look better than we'd first reported, so we corrected them.

### Trying to make it smaller

The winning model was big: about 124 MB, vs our pre-transcription app size of 15MB. We wanted to try to shrink the model if we could and the usual way to do this is **int8 quantisation**: storing each number in 1 byte instead of 2. We built ncnn's tools from source and gave it a go.

The smallest part of the model, the joiner, converted and worked. The main part, the encoder, never loaded. sherpa-ncnn uses some custom layer types that ncnn's model writer doesn't know about, so any rewrite of the file put the weights that followed them in the wrong place. Even rewriting the model with no quantisation at all produced nonsense. That could explain why k2-fsa never published an int8 version of its Zipformer models for ncnn.

If it had been possible, a working conversion would have taken it down to about 84 MB, because most of its weights sit in layer types that ncnn doesn't quantise.

### The trade-off

That left a choice:

1. **Put the model in the app.** The app grows from 15MB to 147 MB, but it needs no new permissions, no server, and the sound doesn't leave the device.
2. **Download the model the first time someone uses voice typing.** A small app, but it would need permission to use the internet, and a server, which shifts the app's privacy-first story slightly.
3. **Ship the small model.** The app still grows to 53 MB and we get half the accuracy in café noise over the bigger model.

We chose the first. Following our privacy-first principle, we regenerated the model files ourselves from k2-fsa's original checkpoint with icefall's published export script, and checked them against the copy we'd tested: two of the three files were identical, and five test clips gave the same text.

## Building it

The speech engine is compiled from source into the same native library as the camera's text recognition, so ncnn is linked once. Every source archive is pinned by its checksum, so a changed download fails the build instead of slipping in.

Before loading, the app checks that each model file exists and is the right size. That sounds fussy, but the native code can crash the whole app on a bad model file instead of reporting an error, so it's better to catch it first.

The engine listens with **greedy search**, which takes the single most likely word at each step. A pause of 2 seconds ends a message and sends it. The model writes in capitals, so the app turns its output into sentence case.

In Side by side, the hearing person taps the microphone on their turn and talks. Their words appear live, each pause sends a message, and they can tap a message to fix it. The next day came **Listen for me**, now called **Transcribe**: a screen for when someone just wants to talk to you. It shows them a message asking them to speak clearly, and turns everything they say into text for you to read along.

## Round three: did we miss something newer?

The model we shipped is from 2023. Speech recognition moves quickly, and the newer English streaming models we'd seen all ran on a sibling project, sherpa-onnx, which needs Microsoft's ONNX Runtime. Microsoft is a BDS boycott target, so we'd ruled them out without measuring. We went back to measure them properly, to know what we were missing.

<div class="table-scroll" role="region" aria-label="Word error rate of newer models" tabindex="0">

| Model | Clean speech | Café noise, 5 dB | Size |
|---|---|---|---|
| Shipped model on sherpa-ncnn | 4.1% | 6.8% | 141 MB |
| The same model on sherpa-onnx, int8 | 4.1% | 6.9% | 190 MB |
| A newer k2-fsa model trained on audiobooks only | 6.7% | 13.6% | 72 MB |
| Kroko, from Banafo | 3.7% | 5.7% | 71 MB |
| NVIDIA NeMo FastConformer, 480 ms | 2.0% | 6.6% | 137 MB |
| NVIDIA Nemotron 0.6B | 2.1% | 3.9% | 662 MB |

</div>

This round measured accuracy on a laptop, not a phone. Nemotron was measured with a shorter silence at the end of each clip than the others.

- **Switching the engine to sherpa-onnx gained nothing.** The same model scored the same, and its int8 version was bigger than our files, not smaller.
- **Kroko was accurate and small, but slow to show words**, about 0.8 seconds later than ours, which you notice when you're reading along live. Its licence was also unsettled.
- **NVIDIA's models were the most accurate.** But NVIDIA is listed by the American Friends Service Committee as a supplier to the Israeli military, citing Ministry of Defense purchases and NVIDIA chips in Elbit's drones. NVIDIA isn't on the BDS lists, but we didn't think the gain justified that. Its results may also be flattered: VCTK, our test audio, is in Nemotron's training data.

So nothing changed. It was still worth doing: we now know what we're choosing not to have, and by how much.

## The "bouque" problem

Then G and I started real-world testing in the app on our phones, and one word sparked a conversation that made me realise there was more we needed to do. Voice typing had transcribed "book" as "**bouque**".

Speech models build words from small pieces of sound. When the model hears a word it doesn't know well, it can join pieces into something that isn't a word at all. A hearing reader can sound "bouque" out and phoentically it's obvious. G pointed out that a deaf reader often can't and that a familiar wrong word, like "boat", is actually easier for them to work out from context. An invented word is a dead end. And nothing on screen told the reader which words might be transcribed incorrectly.

So the question we needed to asnwer was: can the app tell which words it might have got wrong, and offer alternatives?

### Testing it

We used two sets of speech:

- **Our own:** 12 sentences read into Side by side on the phone, deliberately full of tricky words, names and places. They produced 15 messages with 8 misheard words or phrases.
- **The corpus:** the 819 different clips in our benchmark set, clean and noisy, run on the phone.

### Idea one: ask the engine what else it heard

Greedy search only keeps its best guess. Another option, **Beam search**, keeps several guesses, called hypotheses, as it goes, each with a score. We switched it on with 4 paths and looked at the runners-up.

They were disappointing as suggestions. The second guess held the right word for only 2 of our 8 errors: "council" for "counsel", and "can i book" for "kind of book". Most runners-up were near-copies of the best guess, differing only in a trailing word. And the engine can't suggest a word it never learned, so names and places like "Okonkwo" and "Loughborough" never appeared.

But **disagreement** turned out to be a useful signal. When a runner-up with a score close to the best one has a different word in some position, that word is worth checking. How close is close?

<div class="table-scroll" role="region" aria-label="Marking words where the engine's guesses disagree" tabindex="0">

| How close a runner-up must be | Errors marked | Correct words marked |
|---|---|---|
| Very close (0.5) | 10% | 0.7% |
| Close (1) | 21% | 1.2% |
| Fairly close (2) | 39% | 2.8% |
| Anywhere (no limit) | 61% | 9.5% |

</div>

The closeness is a difference in log-probability: how much less likely the engine thought the runner-up was. Loosening the limit catches more errors but marks more correct words, and every needless mark teaches a reader to ignore marks.

### Idea two: let a language model fix it

The obvious answer seemed to be passing the sentence to a small on-device large language model (LLM) and asking it to infer the alternatives from that context. We tried four of the smaller models, given the best guess and the runners-up for our 15 messages:

<div class="table-scroll" role="region" aria-label="Small language models as a second pass" tabindex="0">

| Model | Size | Word errors after (14 before) | Errors fixed |
|---|---|---|---|
| Qwen3 0.6B | 639 MB | 14 | 0 |
| Qwen3 1.7B | 1.8 GB | 19 | 1 |
| SmolLM2 360M | 386 MB | 271 | 0 |
| SmolLM2 1.7B | 1.06 GB | 15 | 1 |

</div>

Two of them fixed the same single error: "counsel tax" to "council tax". Three made things worse. The smallest repeated our instructions back, which counted as 271 word errors. 

This was surprising and disappointing in equal measures. I really thought this would be the easiest fix using a tiny LLM but then it occured to me that Word was putting squiggles under my words back in 2007 and it was doing it long before LLMs became fashionable. Mybe there's a more straightforward solution?


### Idea three: check the dictionary

The invented words have one thing in common: they aren't words. So we checked each one against a word list from SCOWL, a long-standing open English word list by Kevin Atkinson that also says how common each word is.

On our own speech, it marked all 5 invented spellings ("ghany", "luffborough", "ockon kwo", etc) and one correct word, the place name "Peckham". On the corpus it marked 10% of errors and **no correct words at all**. Most errors on clear read speech are real words, so it can't see those. But for the problem that started all this, it was nearly perfect.

It also found 16 "errors" that were really US English spellings: the model wrote "color" and "recognize". Those shouldn't be marked. They should be converted for our UK English testing ground.

### Idea four: suggest words that sound alike

For a marked word, we look for real words that sound like it, using Double Metaphone, a well-known algorithm that turns a word into a code for how it sounds, and words within two letters of it. Then we rank them by how well they match in sound, then by how common they are.

Ranking by sound made a big difference:

<div class="table-scroll" role="region" aria-label="Suggestions for misheard words" tabindex="0">

| Heard | Meant | Ranked by spelling | Ranked by sound, then commonness |
|---|---|---|---|
| bouque | book | bougie, pique, boche | **book**, bug, back |
| gimmo | game | gimme, gamma, gumma | **game**, come, came |
| cott | cut | cot, coth, coat | **cut**, code, cat |
| petul | petrol | petal, betel, pedal | bottle, badly, pedal |

</div>

"Petrol" shows the limit. Some words are too garbled to recover from sound alone, and "azeal" for "will deal" is beyond anything this can do.

### What we decided

Mark a word when it isn't in the word list, or when the engine's close runners-up disagree with it. Underline it, and let the reader tap it to see what else it might be: the engine's own runner-up first, then words that sound alike, most common first. Choosing one replaces the word and shows it was corrected.

Together, the word list and disagreement marked 7 of the 8 errors in our own speech.

And because how much marking helps depends on the person, the reader chooses how much gets marked.

## Two bugs in the engine

There was a problem. With beam search on, the engine often failed to finish a message. In 40 of the 819 clips, 5%, no message was sent even after 3 seconds of silence. With greedy search it was 1. Many other messages gained a word nobody said, like "and" or "i". Once, in café noise, a message never ended and turned into "dededede" for hundreds of characters. That one, we found out later, most likely had nothing to do with beam search.

We traced it to two bugs in sherpa-ncnn's beam search:

- **It loses track of silence.** When two guesses turn out to be the same words, the engine merges them, but keeps whichever arrived first. That throws away the count of how long it has been silent, which is what decides when a message ends. So in silence, the count kept resetting.
- **It prefers invented words in silence.** It ranks guesses by score per word piece, so a guess containing an invented "and" can overtake the empty one. Five seconds of pure silence produced the message "and".

We tried working around them one at a time, and still lost between 5 and 35 messages. So we stopped fighting it. The app now runs the speech through the model once and feeds the result to **two** decoders. Greedy search writes the text and decides when a message ends, exactly as before. Beam search runs alongside it and only supplies the runners-up.

On the 819 clips, every message came out identical to greedy search alone. The cost was about a fifth more processing: a second of speech now takes 0.12 seconds instead of 0.10.

## Speaking your English

Since the model wrote American spellings, and Deaftly follows the English of your phone, we added spelling conversion using VarCon, a companion to SCOWL that lists spelling variants. American, British, Canadian and Australian English each get their own word list and spellings. Irish, New Zealand and South African English use British spelling, because neither list has them.

Only spelling changes, never vocabulary: "elevator" stays "elevator". And a word only changes when every entry for it agrees, so pairs that depend on meaning, like check and cheque or program and programme, are left as heard. In British English that leaves 4,558 conversions. The lists add 2.75 MB to the app.

## Marking, as built

Words Deaftly may have misheard get a wavy underline in the accent colour. Tap one and a small menu headed "Might be" shows up to three alternatives, and Keep, which clears the underline. A word you've corrected gets a dashed underline instead, and tapping it offers the original back. Screen readers announce marked messages as having words to check, with an action for each.

The marking settings page has four levels:

- **0, Off:** nothing is underlined, so there are no extra marks on screen.
- **1, Made-up words:** only words that aren't in the word list. These are almost always mistakes.
- **2, Very similar sounds:** also words where a close runner-up disagreed. This is the default. It catches about a quarter of errors and marks about 1 in 80 correct words.
- **3, Similar sounds too:** a looser limit. It catches about 4 in 10 errors and marks about 1 in 35 correct words.

## The idea we threw away

One more error came up in testing. "I need to book a table" came out as "**Anita** book a table". The word list doesn't mark it, because Anita is a name. The runners-up agreed. So nothing flagged it.

The idea was to look for rare words that sound like a phrase of common words, mark them, and offer the phrase. We tested it properly.

Finding the phrases worked. Using the CMU Pronouncing Dictionary from Carnegie Mellon University, we searched for sequences of two or three common words whose sounds, joined together, are close to the rare word. For "anita" that finds "I need a" and "I need to". For "lettuce" it finds "let us", and for "kenya", "can you".

But it also finds nonsense, like "an eat a". To choose between them we needed to know which phrases people actually say, so we used a language model of word sequences published with LibriSpeech. It's built from old books, which are full of names, so it rated "Anita" about as likely as "I need to". "To book a table" is rare in English written before 1925.

Then we asked how often the error really happens. We ran the Edinburgh International Accents of English Corpus, recordings of video calls between friends with 138,728 words across first- and second-language English, through Deaftly's speech engine. Of 1,931 errors on rare words, only **20** were a phrase heard as one rare word: about 1 in 7,000 words. "Roll a" became "roller", "can go" became "congo", "my cup" became "makeup".

The most generous setting offered the right phrase 17 times, while marking 2,146 words that were already correct. It would also have added about 6 to 11 MB to the app. We dropped it. Names stay unmarked.

## Dededede

The "dededede" came back. One of us left voice typing on, switched to another app, and came back a minute later. Nobody had been talking, just a kettle boiling and someone quietly singing. The screen was full of "Dedededede", about 550 characters of it.

It didn't happen on a laptop. We ran the same model with the same settings through café, station and traffic noise, steady hiss, low rumble and synthetic humming, 5 minutes of each, and never saw it. So we went back to the phone, a OnePlus 13, and recreated the conditions from the first time we'd seen it: one recogniser fed every one of the 819 test clips back to back, like one very long conversation.

It broke 991 seconds in, about 16 minutes, during café noise. Worse, it never recovered. Every one of the remaining 667 clips came out as "dededede" and nothing else.

### Why

The speech model doesn't start from scratch with each chunk of sound. It carries a memory forward, so it knows what came just before. Deaftly keeps one recogniser for as long as voice typing is on, even while you're in another app, so that memory runs for the whole conversation.

On phones, ncnn stores numbers in a 16-bit format called half precision by default. It's faster than the usual 32 bits, but it can't hold a number bigger than 65,504. On the phone, one value in the model's memory grew past that. It became infinity, then "not a number", and from then on every calculation that touched it was garbage. On a laptop, ncnn uses 32-bit numbers, which is why we'd never seen it there.

### Choosing a fix

We tried each option on the same long run of clips:

<div class="table-scroll" role="region" aria-label="Fixes for the runaway" tabindex="0">

| Option | Runs away? | Cost |
|---|---|---|
| Half precision, as shipped | Yes, at 991 seconds, for good | |
| Half precision storage, 32-bit sums | Yes, at exactly the same point | Not measured |
| 32-bit throughout | No | About 1.5 times slower |
| Clear the memory after every message | No | Drops the first words of the next message |
| bfloat16 | No | About 8% slower |

</div>

Clearing the memory looked tempting, but without it the model needs a moment to get going: "I am a lucky man" became "A lucky man". The second row showed that the problem was in how the numbers are stored, not how they're added up.

bfloat16 is another 16-bit format. It keeps the same range as 32-bit numbers and gives up some precision instead, so the memory can't overflow. On all 819 clips its word error rate was 4.9%, the same as before, and every noise type stayed within 0.4 points.

### Belt and braces

We added two safety nets as well. If the model's memory ever goes bad again, the recogniser starts afresh instead of staying broken. You'd lose the message in progress, not the rest of the conversation. And Deaftly never shows or sends a word that's just one short sound repeated over and over. Repeated words, like "no no no no", still come through.

A new test now feeds all 819 clips, 88 minutes of speech, through one recogniser and fails if the messages stop coming.

## What's still hard

- **Names and places.** No engine can reliably write "Okonkwo" or "Aaliyah" from sound alone. Marking at least shows you where to look.
- **Regional words.** Everyday words and place names that aren't in SCOWL get marked when they shouldn't. A personal dictionary, so you can teach Deaftly your words, is planned.
- **Older phones.** We expected a mid-range phone to take two to three times as long as the flagship. When we measured a Pixel 6a, an upper mid-range phone from 2022, a second of speech took about 0.19 seconds. The flagship took between 0.12 and 0.17 seconds across runs, depending on how warm it was. So the Pixel 6a took up to one and a half times as long, still more than five times faster than speech, with the same 4.9% word error rate. That was before the bfloat16 fix, which added about 8% on the flagship. Older and cheaper phones are still unmeasured.
- **Real places.** Read speech mixed with recorded noise isn't the same as someone talking at a busy counter. Recordings of real conversations would tell us more.

## Thanks

Voice typing stands on other people's open work: k2-fsa's sherpa-ncnn and icefall, Tencent's ncnn, the LibriSpeech and GigaSpeech datasets, VCTK and DEMAND, SCOWL and VarCon by Kevin Atkinson, the CMU Pronouncing Dictionary, and the Edinburgh International Accents of English Corpus. Thank you to everyone who builds and shares them.
