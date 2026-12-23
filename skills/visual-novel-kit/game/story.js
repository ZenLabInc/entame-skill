window.VN_STORY = String.raw`
// ============================================================
//  終点、忘れもの係 / Last Stop, Lost & Found
//  visual-novel-kit の見本の物語。この 1 ファイルが台本のすべて。MIT License.
//  書き方は SKILL.md の「台本の書き方」。「|」のうしろが 2 つめの言語。
// ============================================================

@title 終点、忘れもの係 | Last Stop, Lost & Found
@langs ja en
@id last-stop
@theme paper
@titlescreen bg=title char=tomori face=smile pos=71 bgm=july

@char me わたし | Me   color=#4a5a96
@char tomori 灯 | Tomori   color=#a4511d look="type=f hair=bob hairColor=#34406e inner=#2fa39a eyeColor=#e39a35 outfit=station color=#2f3f74 accent=#e8973a cap=1 earring=1"
@char minato 湊 | Minato   color=#2b7168 look="type=m hair=short hairColor=#8a6a58 eyeColor=#4f9d8c outfit=coat color=#4a5064 accent=#7a4a30"
// 七年前の湊。名前は同じで、服だけ違う / Minato seven years ago: same name, different clothes
@char minato7 湊 | Minato   color=#2b7168 look="type=m hair=short hairColor=#9a7560 eyeColor=#4f9d8c outfit=hoodie color=#c9803f accent=#3f7f8f"

@bg train draw="train time=night rain=1" alt="夜の電車の中。窓の外は雨 | Inside a night train, rain outside"
@bg platform_rain draw="platform time=night rain=1" alt="雨の夜のホーム。看板に「夜凪」 | A station platform on a rainy night. The sign reads Yonagi"
@bg title draw="platform time=night sign=none" alt="月夜の海辺のホーム | A seaside platform under the moon"
@bg platform_dawn draw="platform time=dawn" alt="朝日のさす海辺のホーム | The seaside platform at sunrise"
@bg office draw="office time=night rain=1 hour=0.17" alt="忘れもの預かり所。棚に荷物が並ぶ | The lost and found office, shelves full of things"
@bg office_late draw="office time=night hour=0.43" alt="忘れもの預かり所。雨はやんでいる | The lost and found office. The rain has stopped"
@bg clubroom draw="room time=dusk" alt="夕焼けの部室 | A music club room at sunset"
@bg tape draw="tape" cg=1 alt="缶の中のカセットテープ | A cassette tape in a cookie tin"

@var honest 0
@var drink ""

@ending claimed 受け取り | Claimed   hint="三つの質問に、本当のことを答える | Answer her questions with the truth"
@ending extended 延長 | Extended   hint="もう少しだけ、時間をもらう | Ask for a little more time"
@ending station 駅のもの | Property of the Station   hint="自分のものではない、と言う | Say it isn't yours"

// 七月の曲。途中で終わる版・続きのある版・発車メロディ / The July song: unfinished, finished, and as a departure jingle
@song july bpm=78 inst=bell chords="C G Am Em F C Dm G" melody="E5 - G5 - E5 - D5 C5 | D5 - - B4 G4 - . . | C5 - E5 - C5 - B4 A4 | B4 - - G4 E4 - . . | A4 - C5 - F5 - E5 D5 | E5 - - C5 G4 - . . | F5 - E5 - D5 - C5 - | D5 - - - - - . ."
@song july_full bpm=84 inst=piano chords="C G Am Em F C Dm G F G Em Am F G C C" melody="E5 - G5 - E5 - D5 C5 | D5 - - B4 G4 - . . | C5 - E5 - C5 - B4 A4 | B4 - - G4 E4 - . . | A4 - C5 - F5 - E5 D5 | E5 - - C5 G4 - . . | F5 - E5 - D5 - C5 - | D5 - - - - - . . | F5 - E5 - D5 - C5 - | D5 - E5 - G5 - - - | G5 - - E5 B4 - D5 - | C5 - - - - - E5 - | A5 - - G5 F5 - E5 - | D5 - - E5 D5 - B4 - | C5 - - - - - - - | . . . . . . . ."
@song depart bpm=112 inst=bell loop=no chords="C G Am Em" melody="E5 - G5 - E5 - D5 C5 | D5 - - B4 G4 - . . | C5 - E5 - C5 - B4 A4 | B4 - - G4 E4 - - -"


// ------------------------------------------------------------
== start
@bgm stop
@amb rain
@bg train black 1.4
@se train
起きたら、終点だった。
| I woke up at the end of the line.
{夜凪|よなぎ}、夜凪。この電車は、車庫に入ります。
| "Yonagi. This is Yonagi. This train is now out of service."
降りるはずの駅を、十一個も過ぎている。
| I had slept through my stop, and the ten after it.
二十九歳、会社員。今週は毎晩、終電だった。
| Twenty-nine, office worker. I'd caught the last train every night this week.
@bg platform_rain fade 1
@weather rain
時計は {0時5分|れいじごふん}。上りの電車は、もうない。
| Five past midnight. No more trains back.
雨のホームに、明かりのついた窓が、ひとつだけ。
| On the rainy platform, a single window was still lit.
札には「忘れもの預かり所」。その下に、小さな手書きの文字。
| The sign said LOST & FOUND. Below it, in small handwriting:
「ご自由にお持ちください(忘れた方に限る)」
| "Please help yourself. (If you're the one who lost it.)"

// ------------------------------------------------------------
== office
@se door
@weather none
@bg office fade 1
@bgm calm
@show tomori normal center
tomori(駅員|Station clerk): お待ちしていました。
| I've been expecting you.
me: ……人違いだと思います。寝過ごしただけなので。
| …I think you've got the wrong person. I just fell asleep.
tomori(駅員|Station clerk)[serious]: 終点まで寝過ごす方は、三種類です。疲れた方。酔った方。忘れものがある方。
| Three kinds of people sleep through to the last stop. The tired, the drunk, and those who left something behind.
me: 疲れた方です。
| I'm the tired kind.
tomori(駅員|Station clerk)[smile]: 兼ねる方も、多いですよ。
| Many people qualify twice.
tomori[normal]: 係の{灯|ともり}です。忘れもの係、九年目になります。
| My name is Tomori. This is my ninth year in Lost & Found.
灯さんは、棚の上の大きなクマに、軽く頭を下げた。
| She gave a small bow to the stuffed bear on the shelf.
tomori: こちらは、副駅長。小さいころの持ち主が、大きくなって迎えに来たのですが。
| This is our deputy stationmaster. His owner did come back for him, all grown up.
tomori[gentle]: 「この子にはもう、ここの仕事があるから」と、置いていかれました。
| She said, "He has a job here now," and left him with us.
tomori[serious]: わたしより、{^役職が上}です。
| He outranks me.
思わず、笑ってしまった。笑ったのは、何日ぶりだろう。
| I laughed before I could stop myself. I couldn't remember the last time.
@se can
tomori[smile]: 冷えたでしょう。始発までは長いですよ。どちらにします？
| You must be cold, and it's a long wait for the first train. Which would you like?
* 缶のコーンポタージュ -> next ; drink = "soup"
| Hot corn soup in a can
* 缶のココア -> next ; drink = "cocoa"
| Hot cocoa in a can
@if drink == "soup"
tomori[serious]: 通ですね。最後のひと粒は、あきらめるのが作法です。
| A connoisseur. Etiquette requires you to give up on the last kernel.
@else
tomori[serious]: よく振ってどうぞ。だいたいのものは、いいところが底に沈んでいます。
| Shake it well. With most things, the good part has sunk to the bottom.
@end
@jump tin

// ------------------------------------------------------------
== tin
tomori[normal]: さて。お客さまに、お預かりものがひとつあります。
| Now, then. We are holding one item for you.
@se paper
灯さんは棚から、緑色のクッキーの缶を下ろした。
| From the shelf she took down a green cookie tin.
tomori[serious]: 保管期限は、今夜の {0時半|れいじはん}。あと、二十分です。
| It's held until half past midnight tonight. That's twenty minutes from now.
缶には、荷札がついていた。
| There was a tag tied to it.
@bgm stop
@se heart
わたしの名前だった。{w0.5}わたしの字で。
| It had my name on it.{w0.5} In my handwriting.
tomori[normal]: ご本人か確かめるため、三つだけ質問をします。
| To confirm that you're the owner, I'll ask you three questions.
tomori[serious]: 正しい答えでなくて、かまいません。{w0.3}本当の答えを、お願いします。
| They don't have to be the right answers.{w0.3} Only true ones, please.
@bgm night
tomori: ひとつめ。中に入っているのは、何ですか。
| Question one. What is inside?
* カセットテープ -> q1_true ; honest += 1
| A cassette tape
* クッキーの缶なので、クッキーでは？ -> q1_joke
| It's a cookie tin, so… cookies?

== q1_true
tomori[surprise]: ……早いですね。
| …That was quick.
me: いまどきカセットで録る馬鹿は、ふたりしかいなかったので。
| Only two people were silly enough to still record on cassette.
tomori[gentle]: ふたり。{w0.4}……はい。控えておきます。
| Two people.{w0.4} …Yes. I'll make a note of that.
@jump open_tin

== q1_joke
tomori[laugh]: 七年もののクッキーですか。それは、わたしも開けたくないです。
| Seven-year-old cookies? Then I don't want to open it either.
灯さんが缶を傾けると、{^かたん}、と鳴った。
| She tilted the tin. Something went clack.
クッキーの音ではなかった。わたしは、その音を知っていた。
| It wasn't the sound of cookies. I knew that sound.
@jump open_tin

// ------------------------------------------------------------
== open_tin
@se tape
@bg tape iris 1
黒いカセットテープ。ラベルに「七月の曲(仮)」。
| A black cassette. The label said "July Song (working title)."
「(仮)」のほうが、曲名より大きく書いてある。{湊|みなと}の字だ。
| "Working title" was written bigger than the title. That was Minato's handwriting.
@hide all cut
@amb stop
@bg clubroom white 1.4
@bgm july
@show minato7 laugh center slide
七年前。大学四年の、七月。
| Seven years ago. July, our last year of university.
minato7[laugh]: できた！　最後の四小節以外は！
| It's done! Except for the last four bars!
me: それは「できた」って言わない。
| That is not what "done" means.
minato7[smile]: 終わりは、おまえが書いてよ。おれ、終わらせるの下手だからさ。
| You write the ending. I'm bad at ending things.
窓の外で、日が沈みかけていた。湊は、しばらくギターの弦をいじっていた。
| Outside, the sun was going down. For a while Minato fiddled with a guitar string.
minato7[serious]: ……おれ、音楽でやっていこうと思う。{w0.4}一緒に、やらないか。
| …I'm going to try to live off this.{w0.4} Do it with me.
@bgm stop
わたしは、すぐに返事ができなかった。
| I couldn't answer right away.
就職は、もう決まっていた。四小節は、書けなかった。
| I already had a job waiting. I never wrote the four bars.
返事を延ばして、電話に出なくなって、それきりになった。
| I put off answering. Then I stopped picking up his calls. And that was that.
@hide all
@bg office_late white 1.4
@bgm night
@show tomori normal center
雨は、いつのまにか、やんでいた。
| At some point, the rain had stopped.
tomori[normal]: ふたつめ。これを、どこで失くされましたか。
| Question two. Where did you lose it?
* この駅のベンチに、忘れました -> q2_forgot
| I forgot it on the bench at this station
* 失くしたんじゃない。置いていったんです -> q2_left ; honest += 2
| I didn't lose it. I left it there
* 覚えていません -> q2_blank
| I don't remember

== q2_left
言ってから、自分の声に驚いた。七年間、誰にも言わなかったことだ。
| My own voice startled me. In seven years I had never told anyone.
me: 捨てることも、持っていることも、できなくて。海の見える駅なら、いいかと思って。
| I couldn't throw it away, and I couldn't keep it. I thought, maybe a station by the sea.
tomori[gentle]: ……届けの用紙には「置き忘れ」という欄しか、ないんです。
| …Our form only has a box for "left by accident."
tomori[smile]: ずっと、ひとつ足りないと思っていました。
| I've always thought it was missing one.
@jump ledger

== q2_forgot
tomori[normal]: 置き忘れ、ですね。
| Left by accident. I see.
tomori[serious]: ベンチの真ん中に、まっすぐ。お名前の荷札まで、つけて。
| In the exact middle of the bench. Perfectly straight. With a name tag.
わたしは、手の中の缶を見た。もう、ぬるくなっていた。
| I looked down at the can in my hands. It had gone lukewarm.
@jump ledger

== q2_blank
tomori[sad]: そうですか。
| I see.
tomori: ……何を覚えていないのか、よく覚えていらっしゃるお顔です。
| …You have the face of someone who remembers exactly what they've forgotten.
わたしは、返事をしなかった。それが返事になっていた。
| I didn't answer. Which was an answer.
@jump ledger

// ------------------------------------------------------------
== ledger
me: でも、変です。忘れものの保管って、ふつう三か月でしょう。もう七年ですよ。
| But this is strange. Don't you only keep things for three months? It's been seven years.
tomori[smile]: よくお気づきで。
| Well spotted.
tomori[normal]: 期限が来るたびに、延長の手続きをされる方が、いるんです。
| Each time it comes due, someone files for an extension.
@se paper
灯さんが、帳簿を開いた。三か月おきに、同じ名前が並んでいる。
| She opened the ledger. Every three months, the same name.
一回、二回、三回……{w0.4}二十七回。
| Once, twice, three times…{w0.4} Twenty-seven times.
@bgm stop
@se heart
@shake
ぜんぶ、湊の字だった。
| All of it in Minato's handwriting.
@bgm july
tomori[gentle]: 始発でいらして、名前を書いて、ベンチに少し座って、帰られます。
| He comes on the first train, signs his name, sits on the bench a while, and goes home.
me: ……自分で、持って帰ればいいのに。
| …He could have just taken it home himself.
tomori: わたしも、そう申し上げました。
| I told him the same thing.
tomori[smile]: 「終わりを書くのは、おれじゃないんで」だそうです。
| He said, "I'm not the one who's supposed to write the ending."
言葉が、出てこなかった。
| I had no words.
tomori[sad]: ただ、今回はまだ、いらしていません。{w0.4}期限まで、あと六分です。
| But this time, he hasn't come.{w0.4} And there are six minutes left.
@if honest < 2
tomori: ……それに、わたしはまだ、本当の答えを聞いていない気がします。
| …And I have a feeling I haven't heard the true answer yet.
@end
tomori[serious]: 三つめの質問です。{w0.5}これは、あなたのものですか。
| Question three.{w0.5} Is this yours?
* はい。わたしのものです。受け取ります -> claim ; if honest >= 2
| Yes. It's mine. I'll take it
* ……もう少しだけ、預かってもらえますか -> extend
| …Could you hold on to it a little longer?
* いいえ。わたしのものじゃ、ありません -> deny
| No. It isn't mine

// ------------------------------------------------------------
== claim
tomori[smile]: では、こちらに受け取りのサインを。
| Then please sign for it here.
持ち主の欄に、自分の名前を書いた。七年ぶりに書く字みたいに、震えた。
| I wrote my name on the line marked OWNER. My hand shook as if I'd forgotten how.
tomori[normal]: 聴いていかれますか。動くデッキがあります。{w0.3}忘れものですが。
| Would you like to hear it? We have a working tape deck.{w0.3} It's lost property, too.
@bgm stop
@se tape
@bg tape fade 1
@wait 1
@bgm july
雑音のむこうで、若いふたりが笑っている。それから、あの曲が始まった。
| Behind the hiss, two young people were laughing. Then the song began.
下手だった。{w0.6}下手で、まっすぐで、最後の四小節だけが、なかった。
| We were terrible.{w0.6} Terrible, and wholehearted, and missing the last four bars.
@bgm stop
曲が途切れて、テープだけが回っている。
| The music broke off. The tape kept turning.
@wait 1.2
@bgm july_full
気づいたら、口ずさんでいた。
| Before I knew it, I was humming.
続きを。書けないと思っていた、七年ぶんの続きを。
| The rest of it. The seven years of it I'd thought I couldn't write.
@bg office_late fade 1
@show tomori tears center
tomori[tears]: ……それは、忘れないうちに、届けたほうがいいです。
| …You should deliver that. Before you forget it.
時計は、{0時26分|れいじにじゅうろっぷん}。
| The clock said 12:26.
* 湊に、電話をかける -> call
| Call Minato
* きちんと書けてから、にする -> not_yet
| Wait until I've written it properly

== call
@bgm stop
@se phone
@wait 2
番号は、変わっていなかった。二回鳴って、つながった。
| His number hadn't changed. It rang twice, and connected.
minato: ……はい。
| …Hello?
me: 終わり、書いた。
| I wrote the ending.
電話のむこうで、長い、長い、{w0.7}沈黙。
| On the other end, a long, long{w0.7} silence.
minato: ……遅いよ。
| …You're late.
minato: 延長、今夜はやめようと思ってた。もう、終わりにしようって。
| I wasn't going to extend it tonight. I'd decided to let it end.
minato: なのに、駅の前まで来てさ。{w0.4}雨がやんでも、帰れなくて。
| But I came all the way to the station anyway.{w0.4} And when the rain stopped, I couldn't leave.
me: 駅の前って、どこの。
| Which station?
@se door
@wait 0.6
@show tomori surprise left
@show minato smile right slide
minato[smile]: ……ここの。
| …This one.
@bgm july_full
tomori[laugh]: 本日の窓口は、あと三分です。{w0.3}おふたりとも、どうぞ中へ。
| This counter closes in three minutes.{w0.3} Please come in, both of you.
@hide all
@bg platform_dawn white 2
始発までの五時間。引き取り手のないギターを借りて、三人で、最後の四小節を直した。
| Five hours until the first train. We borrowed a guitar nobody had claimed, and the three of us worked on the last four bars.
@show minato laugh right
minato[laugh]: できた！
| It's done!
me: 今度は、本当にね。
| This time, it really is.
@show tomori gentle left
tomori[gentle]: 確かに、お渡ししました。{w0.3}缶も、忘れずにお持ちください。
| Your item has been returned.{w0.3} Please don't forget the tin.
@if drink == "soup"
tomori[smile]: それと、ポタージュの最後のひと粒。……取れていましたね。お見事です。
| And that last kernel of corn… you got it out. I was impressed.
@else
tomori[smile]: それと、ココア。底まで、きれいに飲まれていましたね。
| And the cocoa. I noticed you drank it right to the bottom.
@end
@hide all
朝日の中を、上りの始発がすべりこんでくる。
| The first train slid in through the morning light.
わたしは七年ぶんの忘れものを抱えて、{w0.4}ふたりぶんの席に座った。
| I got on with seven years of lost property in my arms,{w0.4} and found us two seats.
@ending claimed

== not_yet
me: きちんと、書きます。だから……それまで、もう少しだけ。
| I'll write it properly. So… until then, just a little longer.
@bgm night
@jump extend

// ------------------------------------------------------------
== extend
tomori[gentle]: 延長ですね。{w0.3}はい。承ります。
| An extension.{w0.3} Of course.
tomori[normal]: 持ち主の方がご自分で延長されるのは、初めてです。
| This is the first time the owner has filed one in person.
@se paper
二十七個ならんだ湊の名前の下に、わたしの名前を書いた。
| Under twenty-seven of Minato's signatures, I wrote my own.
インクが乾くまで、灯さんは何も言わなかった。
| Tomori said nothing until the ink was dry.
me: 次にこの人が来たら、伝えてもらえますか。{w0.4}「終わりは、いま書いてる」って。
| When he comes next, could you tell him something?{w0.4} "I'm working on the ending."
tomori[serious]: 伝言は、忘れもの係の仕事ではないのですが。
| Messages are not, strictly speaking, the work of Lost & Found.
tomori[smile]: ……なくさないように、お預かりします。
| …I'll take good care of it.
@hide all
@bg platform_dawn fade 2
@bgm july
始発を待つあいだ、ホームのベンチに座った。
| While I waited for the first train, I sat on the platform bench.
真ん中ではなく、端に。{w0.4}ひとりぶん、空けて。
| Not in the middle. At one end,{w0.4} leaving room for one more.
手帳を開いて、三か月後の今日に、丸をつけた。
| I opened my planner and circled today's date, three months from now.
それから五本の線を引いて、最初の音を、書いた。
| Then I drew five lines, and wrote down the first note.
@ending extended

// ------------------------------------------------------------
== deny
tomori[sad]: ……そうですか。
| …I see.
me: 同じ名前の、別の人だと思います。
| It must be someone else with the same name.
tomori[normal]: 承知しました。では期限をもって、この駅のものになります。
| Understood. When the time is up, it will become the property of this station.
@bgm stop
時計の針が、{0時半|れいじはん}を指した。{w0.4}かちり、と、小さな音。
| The hands of the clock reached half past twelve.{w0.4} A small click.
何かが終わる音は、いつも、思ったより小さい。
| The sound of something ending is always quieter than you expect.
@hide all
@fade out
@wait 1.2
@bg platform_dawn fade 2
@amb sea
ベンチで少し眠って、発車のメロディで目が覚めた。
| I dozed on the bench, and woke to the departure melody.
@bgm depart
@wait 2.5
……知っている曲だった。
| …I knew that tune.
七月の曲。最後の四小節がない、あの曲。
| July Song. The one without its last four bars.
@show tomori smile center
tomori[smile]: 駅のものに、なりましたので。{w0.4}さっそく、使わせていただいています。
| It belongs to the station now.{w0.4} So we've put it to use.
ホームの女の子が、鼻歌で、勝手に続きを作っていた。
| A little girl on the platform was humming along, making up the rest as she went.
わたしが七年書けなかった四小節を、三秒で。
| The four bars I couldn't write in seven years. It took her three seconds.
@show tomori gentle
tomori[gentle]: またのお忘れを、お待ちしております。
| We look forward to your next loss.
@hide all
電車が動きだす。{w0.4}気づけばわたしも、その続きを口ずさんでいた。
| The train began to move.{w0.4} And I found that I was humming it, too.
@ending station
`;
