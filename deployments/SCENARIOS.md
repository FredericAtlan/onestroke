# Scenarios played on Stellar testnet

Test accounts and test money only. Replay with `node --experimental-strip-types scripts/scenarios.ts`.
Each scenario runs in its own private circle. Balances are what each party holds in the core contract at the end; test delays are minutes.

**51 of 51 scenarios passed**, 2026-12-19.

Contract code (wasm hash): core `26f4edc53b185474b21b10b5dd74485486edbab6887af24e8d56807b3a40ec0f`, commerce `01931855de83b65e322d3d8b105d02e2310f45a978a18db23bb290c3f7a0e0e2`.

A call refused at simulation leaves no transaction. A call missing a required signature is sent anyway: it is recorded as a failed transaction.

## F1 — Normal path

The owner locks 1000, the artisan declares the work done, the site foreman validates.

- Expected: artisan credited 1000 and gets the 100 bond back
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCVOELF5LDCVIUHMZ273DET4ESFYISLD4VAQSCSLNWYBARJ2LNHTJK5Q), [token](https://stellar.expert/explorer/testnet/contract/CDT6ZXHN3RP3FKWVRXG7LUP2ETHWXKDG7PNJHWI3YHEUJ6BGNULAOQIV), [commerce](https://stellar.expert/explorer/testnet/contract/CBZC7SLPV3TF2HUPJ7WSPBT2S7EIL3F44UADZUPFSY6HZXHOVODVIHXH)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [35d21e2f43a5…](https://stellar.expert/explorer/testnet/tx/35d21e2f43a51cc15438d2f2d265c363c6c27a1f2988fd85370e81cc06203c10) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [591011deded0…](https://stellar.expert/explorer/testnet/tx/591011deded09070ee840a3814985f79795b91c90712160297306daeb06c2a57) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [7c54598b189f…](https://stellar.expert/explorer/testnet/tx/7c54598b189f36805178a925be3683d91e9d544091e8d5a2c20c6d6d14dc5016) | owner 0, artisan 0 | 1100 |
| Foreman validates | [b5876ecdfc45…](https://stellar.expert/explorer/testnet/tx/b5876ecdfc45b96aee6cbdbd3cb8f9a4f7be7e8af909d65f0031d83deab9d8ba) | owner 0, artisan 1100 | 0 |

## F2 — Owner validates alone, no site foreman

Without a foreman the owner accepts the work and pays it himself.

- Expected: artisan credited 1000 and gets the 100 bond back
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD2NMC6F5LOOME4IYGERWNJPNXCIJP3SMPULT5NXURAHIUUSNQZLYDI5), [token](https://stellar.expert/explorer/testnet/contract/CDBVMPBM5BFOPYJZ3PH7GB2OS4BBDU5NVOE23UQ46SOGAQ54NGRS3BGZ), [commerce](https://stellar.expert/explorer/testnet/contract/CDQWFJQX6IAFKBA25V6MZDGHZVL4MZJDWWU226ORSP6RAOC5MBTD7UBA)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [334a0750a6bd…](https://stellar.expert/explorer/testnet/tx/334a0750a6bdaf3c4d1eb0699e6fc8c1356fbe02e4066f37499d6bdab4404665) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [f2177df9a422…](https://stellar.expert/explorer/testnet/tx/f2177df9a422ee57d81c1f79d7aae594316b7ae2bb1b8e3b9928446f031cbeca) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [e5587d026804…](https://stellar.expert/explorer/testnet/tx/e5587d026804f2d7b5c2ce4be67c00668ab873124685382daacf94562a53ff7c) | owner 0, artisan 0 | 1100 |
| Owner accepts and pays | [c338c0ce5603…](https://stellar.expert/explorer/testnet/tx/c338c0ce560347b259e0a0c97d03376627217903a3f15f37690c7720ef4ca115) | owner 0, artisan 1100 | 0 |

## F3 — Deadline passes with nothing done, the keeper bot calls execute

Nothing is declared. A bot with no power over amounts triggers the refund.

- Expected: owner gets 1000 plus the 100 bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CABZCIYQJUTS7WYYS7ICAQ4L4MTIUKTWWOSAWA5KEK3YETMQAJ3LSXMG), [token](https://stellar.expert/explorer/testnet/contract/CBEIXEBG5QZ5U54EZGRXEENF65JVQHENKVHLR5GICMFH2ICOI25TPRZI), [commerce](https://stellar.expert/explorer/testnet/contract/CC22QZ53UYX6O7KHKXGC6557ERGVCZHBNKG47R62XQETZC5INICYERST)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [5b2d06acb6de…](https://stellar.expert/explorer/testnet/tx/5b2d06acb6deb36554afe6b8389a7d8daccd4bb21811db10c83fe46607cddcc3) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [d315051205fc…](https://stellar.expert/explorer/testnet/tx/d315051205fc482dddb90755a9f1f398a7cfee213bce9cc29582da2940652237) | owner 0, artisan 0 | 1100 |
| Keeper bot calls execute (deadline missed) | [61913e7d2dab…](https://stellar.expert/explorer/testnet/tx/61913e7d2dab474f1f208be8bd6c8c333d88654102cc644f47833cd0b9bcf394) | owner 1100, artisan 0 | 0 |

## F4 — Manual refund while the bot is stopped

No bot: the owner calls execute himself once the deadline has passed.

- Expected: owner gets 1000 plus the 100 bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAKXM2XAVTJRMGNCUK3RG67GCGQHWPWWPMFVZJYBYCCGAUZMXF6YWRC2), [token](https://stellar.expert/explorer/testnet/contract/CDPS5FZJRX2GNQJTTZFDIRCP3VDLVBCUOSYBGS2FADVGCKWFLR35FTRW), [commerce](https://stellar.expert/explorer/testnet/contract/CBYOD3B5OTFMQGYALB2IYQDW2LHWT5UQ2LF67TK2UHUAWLVG3EJMWQR7)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [302f16a5cbd3…](https://stellar.expert/explorer/testnet/tx/302f16a5cbd325c1c6878fdf7700519cd35b368f4c80b620a7338c54077ec2ee) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [76701acccae1…](https://stellar.expert/explorer/testnet/tx/76701acccae104eec865fd9d15412cd36af49cfbdb26d52e4595f45698621623) | owner 0, artisan 0 | 1100 |
| Owner calls execute himself | [b2da123ebf33…](https://stellar.expert/explorer/testnet/tx/b2da123ebf3342ec8db8e14ac345fc9d6bc7da1bcd01942547a017159a674cf5) | owner 1100, artisan 0 | 0 |

## F5 — Deadline extension

The owner extends the deadline: execute is refused at the old date and no penalty applies.

- Expected: old deadline has no effect; artisan paid 1000 without penalty
- Obtained: balances: owner 0, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCVLF4R3IGAXKG7WADOCXRKZFQSOVATS5KHGZDKJM6Z5VKRRMRS5DAZU), [token](https://stellar.expert/explorer/testnet/contract/CDI3VI42TND6LPFBVBMBERKLRZUIGRIVS5DEYBQNQWAJ5OF5TH5ODKZJ), [commerce](https://stellar.expert/explorer/testnet/contract/CANX2TXDLLLPNMA3QXZPM4FSG7USDNAQUNEM2WRKDT7QBC4A7SZPVJQ5)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [ca3134211493…](https://stellar.expert/explorer/testnet/tx/ca31342114930a3c53baf3010abc53fcdba5db854ef5cff8519165507928cd91) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [0f5c60abbe37…](https://stellar.expert/explorer/testnet/tx/0f5c60abbe37548c5d089f4b602e8cb5bb002b05866837998d66be4a40e82549) | owner 0, artisan 0 | 1100 |
| Owner extends the deadline | [9895f46e8007…](https://stellar.expert/explorer/testnet/tx/9895f46e8007e53ea374a5fe88ef6bb7b7bfc9bd647d98aea8e8b9a5a95b5631) | owner 0, artisan 0 | 1100 |
| Refused: Execute at the old deadline — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [6e634abb2ad5…](https://stellar.expert/explorer/testnet/tx/6e634abb2ad5ab72504bc8e08dd40f3883e2a607217eeb7f7119414a3734d4f5) | owner 0, artisan 0 | 1100 |
| Foreman validates | [ce4ad71841ef…](https://stellar.expert/explorer/testnet/tx/ce4ad71841efd0ab695bb76d44dc80f2da5d316258b51f1fade3e7804cab60ad) | owner 0, artisan 1100 | 0 |

## F6 — Late delivery, two penalty periods

5 % per period: declared during the second late period, the artisan loses 10 %.

- Expected: artisan credited 900, owner 100 (plus the bond back to the artisan)
- Obtained: balances: owner 100, artisan 1000
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBJNB2KOALOS6LMW3Z5YOM32I7K2GW25NFWQ75C6RMVELGTVJO6QZCFY), [token](https://stellar.expert/explorer/testnet/contract/CDQAUS4D7X73EATHD7GS4ASSQBGWTHT2OCFUBZM3TG6HWH2OZAJWATLI), [commerce](https://stellar.expert/explorer/testnet/contract/CDILJGKYMBJB7M6XEJBEIBRCJBNLR3XM4XDXLGGJJFTIZWAFCSAYEL44)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [91ee148a9122…](https://stellar.expert/explorer/testnet/tx/91ee148a9122aef2678f8c669d87be036c7946f68c2a2d10d4855bbfc917262f) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [001a1e7f8271…](https://stellar.expert/explorer/testnet/tx/001a1e7f82715328472e39821c14e46729177fd1437500f4be776bc64634b43d) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [8ca3c07a2dfc…](https://stellar.expert/explorer/testnet/tx/8ca3c07a2dfc7814a0b517f0a0a4f0fbc52346009b5a0f8b27aa5278fa8ee17b) | owner 0, artisan 0 | 1100 |
| Foreman validates the net amount | [4819244752fd…](https://stellar.expert/explorer/testnet/tx/4819244752fd11261c7b808c094ddce96ea95d56a54ef1d5febc99697be0a124) | owner 100, artisan 1000 | 0 |

## F7 — Split payment with a supplier

The order gives 40 % to a supplier, who signs it too.

- Expected: artisan 600, supplier 400 (bond back to the artisan)
- Obtained: balances: owner 0, artisan 700, second 400
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBQDAKLNYMSBCA2BICANJ54Q2HCXMRLNM6TN2KFMSOJHAEZDK3N7EK3L), [token](https://stellar.expert/explorer/testnet/contract/CBK35RECJXBYG2KAQMOG4V2HQHKPUWCI4GMN4KFHPP25R33BQVQ2NAW2), [commerce](https://stellar.expert/explorer/testnet/contract/CCC5UJJWZMZ5KDK53PJMNEBY3KPKSWF7ECRW7ZPDIZOLWQ3S6DA7AIA5)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [5016678c3143…](https://stellar.expert/explorer/testnet/tx/5016678c3143706fcf0d2a1cbf945c781628118f4eaf7b05b1a8cd1152a23ca2) | owner 0, artisan 0, second 0 | 100 |
| Order: owner signs, 1000 locked | [0bb7e2f4e2fa…](https://stellar.expert/explorer/testnet/tx/0bb7e2f4e2faa461c10c882396130135ea534026ba0d72eb79d9b62e7b35a329) | owner 0, artisan 0, second 0 | 1100 |
| Order: artisan declares the work done | [72b8a5a4dd00…](https://stellar.expert/explorer/testnet/tx/72b8a5a4dd004777203159d57ba52bf515e4495dd1b2bd77f683ed3bd85063af) | owner 0, artisan 0, second 0 | 1100 |
| Foreman validates | [67520362d5fa…](https://stellar.expert/explorer/testnet/tx/67520362d5fa5a42297c8a7129fcbc53cd681d092885fd63c3357a8a0b36e283) | owner 0, artisan 700, second 400 | 0 |

## F8 — Warranty retention

5 % is kept for a two-minute warranty, then anyone can release it.

- Expected: 950 paid at validation, 50 at the end of the warranty (bond back to the artisan)
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCO5MB6CX6MC2H3ZB3CQ2GQYNFL27FEGJEYVX3YQOY4MTMCADTWZPJ2U), [token](https://stellar.expert/explorer/testnet/contract/CD5JBAZ47WLZ3K2K2S4O627YCYSFLCSXWDSSZ4GOGH4SQ6EQWMXTYMNN), [commerce](https://stellar.expert/explorer/testnet/contract/CBO6ZV5FQF5NARDYUDDWQ3KEHHTO3PQELM3FCIQGCFNFHPFHYUE5MHCQ)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [8a9b6923352c…](https://stellar.expert/explorer/testnet/tx/8a9b6923352ca84236a43ff758240cb6d3c059d4100aababfbb64b2127a9cb4c) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [22d9e7b8a330…](https://stellar.expert/explorer/testnet/tx/22d9e7b8a33056226ccbc9d488aaa75550ce08cafc1be6ee8733c5fdb936ecff) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [8996e1c7a29b…](https://stellar.expert/explorer/testnet/tx/8996e1c7a29be1a9b13c64553b67975e73053d672078dc3828faf8802938f088) | owner 0, artisan 0 | 1100 |
| Foreman validates | [4d453ad93bed…](https://stellar.expert/explorer/testnet/tx/4d453ad93bed5c5dbe27cc14e14796723eba50c9bc0039b319d17b3c745fea10) | owner 0, artisan 1050 | 50 |
| Third party releases the retention | [0e7bc93e48a6…](https://stellar.expert/explorer/testnet/tx/0e7bc93e48a6a48b883c437ddee985021e743919cebca2c50c36d15d5e7ce78e) | owner 0, artisan 1100 | 0 |

## F9 — Swimming pool in five stages, one artisan defaults and is replaced

One order per stage. Stage 3 is never declared: refunded, then given to another artisan.

- Expected: four stages paid, one refunded then redone by another artisan
- Obtained: balances: owner 1100, artisan 4400, second 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAI4K3XZVK5NHOVR4SNDXBKKPXI77ACJINYUMII6HOJYJ5XLEL4TULSG), [token](https://stellar.expert/explorer/testnet/contract/CD7VM5HOI6NOYAMU5Z7CK4IR6VVDSY4NPGPFDUYF3ODNAUDGIJ2PLFZH), [commerce](https://stellar.expert/explorer/testnet/contract/CBAOYWFLHAB4OY65Z5XQM45PKKGL2LJS2XSSEHZQCBFZX67PRV734K4M)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Stage 1: artisan proposes 1000, bond 100 | [c622bb8f393c…](https://stellar.expert/explorer/testnet/tx/c622bb8f393c6169da9658ec2d45ebbc9a4d1437bc60b228ec9c2b97682c7b02) | owner 0, artisan 0, second 0 | 100 |
| Stage 1: owner signs, 1000 locked | [3c26ce9e40ed…](https://stellar.expert/explorer/testnet/tx/3c26ce9e40ed7aa9ba6649bf790e1553722b75f1e124387ca949f17630b76547) | owner 0, artisan 0, second 0 | 1100 |
| Stage 2: artisan proposes 1000, bond 100 | [743d4abb82f9…](https://stellar.expert/explorer/testnet/tx/743d4abb82f914d1919dbc3a4e4ba69ab5d2597ae3614521fbb3d846ddc50270) | owner 0, artisan 0, second 0 | 1200 |
| Stage 2: owner signs, 1000 locked | [a829b4f4db26…](https://stellar.expert/explorer/testnet/tx/a829b4f4db266dec75d984bbd5d1d69bb3f798b965767f5e3b6fdd25a6f1f2db) | owner 0, artisan 0, second 0 | 2200 |
| Stage 3: artisan proposes 1000, bond 100 | [adf3d3093651…](https://stellar.expert/explorer/testnet/tx/adf3d3093651598a2327731ec0d8aaa8a68d31483ca1c2e68469fe9aaac65e0c) | owner 0, artisan 0, second 0 | 2300 |
| Stage 3: owner signs, 1000 locked | [4c01b33d1950…](https://stellar.expert/explorer/testnet/tx/4c01b33d1950033c17925e9a3a0032f09592f108f70847668db06b7246b1feee) | owner 0, artisan 0, second 0 | 3300 |
| Stage 4: artisan proposes 1000, bond 100 | [60eb56b2c73c…](https://stellar.expert/explorer/testnet/tx/60eb56b2c73c1b713406cdd4a2667573d813e5839b14fde34518616ccf1e8db5) | owner 0, artisan 0, second 0 | 3400 |
| Stage 4: owner signs, 1000 locked | [3d435b54c9b1…](https://stellar.expert/explorer/testnet/tx/3d435b54c9b156e1307fdb9c9114fab4378b9dfaa050d43cba55f615cc5bd215) | owner 0, artisan 0, second 0 | 4400 |
| Stage 5: artisan proposes 1000, bond 100 | [3d07edcec774…](https://stellar.expert/explorer/testnet/tx/3d07edcec7747f415ec588047fdb03725de48f666c6f6f670a149c7806ccdef3) | owner 0, artisan 0, second 0 | 4500 |
| Stage 5: owner signs, 1000 locked | [9b910a8f752c…](https://stellar.expert/explorer/testnet/tx/9b910a8f752c743b6b9f5e7f2534bb632d8e82cf202134f68132bd7a90e94287) | owner 0, artisan 0, second 0 | 5500 |
| Stage 1: artisan declares the work done | [67b3fae17f30…](https://stellar.expert/explorer/testnet/tx/67b3fae17f30cbbd1172bb5b991e806022596c5d1414f7b157efc550f37e6c50) | owner 0, artisan 0, second 0 | 5500 |
| Stage 1: foreman validates | [818d88e0d71e…](https://stellar.expert/explorer/testnet/tx/818d88e0d71e7fc3ef276a433e052f38df3e8fbe57a3eede128c72795f3a3fcb) | owner 0, artisan 1100, second 0 | 4400 |
| Stage 2: artisan declares the work done | [3561b1e6e048…](https://stellar.expert/explorer/testnet/tx/3561b1e6e0482490b56fe601119d4f2e3169b82b6f84404c25f4513b369008ae) | owner 0, artisan 1100, second 0 | 4400 |
| Stage 2: foreman validates | [263258dd9fe3…](https://stellar.expert/explorer/testnet/tx/263258dd9fe3aad2ba7cf5a75feb7d8b6ae794c17ff7a6360f27d2dbf8e6e04c) | owner 0, artisan 2200, second 0 | 3300 |
| Stage 4: artisan declares the work done | [ce86108dfe12…](https://stellar.expert/explorer/testnet/tx/ce86108dfe12a69b77db81566b9954f2b226608c7fe9b4e51faa06c53128aed0) | owner 0, artisan 2200, second 0 | 3300 |
| Stage 4: foreman validates | [f3756daf098c…](https://stellar.expert/explorer/testnet/tx/f3756daf098c0cf0da5745b7b539067aa0d9c7d9c26e195f31da73029aaf8c26) | owner 0, artisan 3300, second 0 | 2200 |
| Stage 5: artisan declares the work done | [33ea4c4aa033…](https://stellar.expert/explorer/testnet/tx/33ea4c4aa033633a6f5cb0656b463bea2420da0ff8d800abfefdcca05e0d1653) | owner 0, artisan 3300, second 0 | 2200 |
| Stage 5: foreman validates | [c582edb9260b…](https://stellar.expert/explorer/testnet/tx/c582edb9260be8f46bc7dc281ace97979eac4e0216345473ca40b298f427b020) | owner 0, artisan 4400, second 0 | 1100 |
| Stage 3: refunded to the owner with the bond | [16cb80aa4a5c…](https://stellar.expert/explorer/testnet/tx/16cb80aa4a5ca3e7599b4fb0836f83537962873c4b52501099d89a9decad3656) | owner 1100, artisan 4400, second 0 | 0 |
| Stage 3 again: artisan proposes 1000, bond 100 | [986af4eb4d0e…](https://stellar.expert/explorer/testnet/tx/986af4eb4d0e788210b5fe048670ca043c4a733c70a23c2f6f17fd46cd188ac1) | owner 1100, artisan 4400, second 0 | 100 |
| Stage 3 again: owner signs, 1000 locked | [93dc881f3928…](https://stellar.expert/explorer/testnet/tx/93dc881f3928d96c62b0c65d54b20a74fa5973b6a8b061d094296375ccc4d8a0) | owner 1100, artisan 4400, second 0 | 1100 |
| Stage 3 again: artisan declares the work done | [53d07c90763c…](https://stellar.expert/explorer/testnet/tx/53d07c90763ccf8ec4e34d6bb0129c3d4cb4cab103af01081426597a8773555f) | owner 1100, artisan 4400, second 0 | 1100 |
| Stage 3 again: foreman validates | [ceb27b0069bb…](https://stellar.expert/explorer/testnet/tx/ceb27b0069bbd0ab7668834e5c431abc385d2e2cec6fc7c04b69b20f20629fd0) | owner 1100, artisan 4400, second 1100 | 0 |

## F10 — Three-party signed plan with late penalties per stage

Owner, artisan and foreman sign three stages at once; each stage gets its own penalty.

- Expected: stages paid 1000, 950 and 900; owner gets 150 of penalties (bonds back to the artisan)
- Obtained: balances: owner 150, artisan 3150
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CALO4PXTSES62W4ECSSJNHQYYOB4DOBPUYTHAOHUDDV5A7EFUKN6DOCZ), [token](https://stellar.expert/explorer/testnet/contract/CDHBNQX33EVAYO3CMYKUQ72CGM5J6RJUEHBXYY27M6WZMH5QH6X5C2V6), [commerce](https://stellar.expert/explorer/testnet/contract/CC2MVK6UFWZ7J5NWEUI5UKQS6MEZMDNMRWWUGQ6OYUD37AV67K6FCPSO)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner, artisan and foreman sign the plan: 3000 locked | [4da521f5af6c…](https://stellar.expert/explorer/testnet/tx/4da521f5af6c0766478879f1bf64917bc2589e6558cbc6f5718af464283aebb2) | owner 0, artisan 0 | 3300 |
| Stage 1: artisan declares the work done | [51d63349a121…](https://stellar.expert/explorer/testnet/tx/51d63349a1218289e19b4e222666fd69888cbd5219268f88e0da0d1794ce974b) | owner 0, artisan 0 | 3300 |
| Stage 1: on time, 1000 | [3536bb78c3a8…](https://stellar.expert/explorer/testnet/tx/3536bb78c3a8b5907650a47fe72cd71f8a592235892fb0f21c307d7d3bb93bf9) | owner 0, artisan 1100 | 2200 |
| Stage 2: artisan declares the work done | [de1da239487f…](https://stellar.expert/explorer/testnet/tx/de1da239487f1d73003c88beaf59e731bfc97c3dc73e309a7b9a56510b4fc762) | owner 0, artisan 1100 | 2200 |
| Stage 2: one period late, 950 | [18798315f63c…](https://stellar.expert/explorer/testnet/tx/18798315f63c70a24d9c5ecff8e122fdb5605ea0124f1473baeac5b616603ad5) | owner 50, artisan 2150 | 1100 |
| Stage 3: artisan declares the work done | [d28c926ed92b…](https://stellar.expert/explorer/testnet/tx/d28c926ed92b3d9746d71bf0a64bde78415c6412ff40f257758dd937e75fc5ff) | owner 50, artisan 2150 | 1100 |
| Stage 3: two periods late, 900 | [a8f8b4688a08…](https://stellar.expert/explorer/testnet/tx/a8f8b4688a08c97ffb6e15ca5d5e76810640bb59b2760a724cc53fdd7330cb95) | owner 150, artisan 3150 | 0 |

## F11 — Advance payment

30 % leaves at signature, the rest at validation.

- Expected: artisan 300 at signature then 700 at validation
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CC7D7QWYS2Y3VNOHB6PKSMVECBUWLYTSANBBHC4Y4ZTA3UIMUWSIQV7X), [token](https://stellar.expert/explorer/testnet/contract/CAQPVNR4SNITHJON3DLXVTWLSTEYBEIM3WG7JI2MU6JKAPDKMA5IITGR), [commerce](https://stellar.expert/explorer/testnet/contract/CAKKRVAVWB6EOI6QEONDV3VKCBJILQMPVU76B2KRUCV6ALDRFNO6BA7S)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [cb485c0f0c7d…](https://stellar.expert/explorer/testnet/tx/cb485c0f0c7d19f0c9c55c586aa0c45abc29488aa20b5760552e1e810138aa3f) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [feb28b6ff00e…](https://stellar.expert/explorer/testnet/tx/feb28b6ff00e502f9c75721d777c02a039fc62ac932d3e8164ae1af543323d12) | owner 0, artisan 300 | 800 |
| Order: artisan declares the work done | [76f0d608ea70…](https://stellar.expert/explorer/testnet/tx/76f0d608ea704240b744edbf0199c6d14b5b29433a45046ac0f14188f041f9b9) | owner 0, artisan 300 | 800 |
| Foreman validates | [176036b2b281…](https://stellar.expert/explorer/testnet/tx/176036b2b28196eb2568235f92414775759a96b5c70ce07a98e47c7ec4c20cc6) | owner 0, artisan 1100 | 0 |

## F12 — Validation with reservations, then lifted

The foreman validates 90 %; the rest of the money and of the bond stays locked until he lifts them.

- Expected: 900 paid first, then 100 (bond returned pro rata: 90 then 10)
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBEVHJG6FY3FPVYQX237AVREJYSP2SDZW6GKJZP5YHMKLMGASXI3MRJM), [token](https://stellar.expert/explorer/testnet/contract/CDSEUA6FMXUKWVQLAN3R2R54NKW566Z5LDYDB5ON3TI64QZBMQACUYIB), [commerce](https://stellar.expert/explorer/testnet/contract/CBGVFFM4KIZFHSOOBJHPWRLPC4O24P6YBN4KU3V4UHSOXUZ57EEREFMM)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [227cdaac187f…](https://stellar.expert/explorer/testnet/tx/227cdaac187f6acca8e7297f8474f25bf7c266ff80796d62aa65d0be99f73d1a) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [23cf7fa26389…](https://stellar.expert/explorer/testnet/tx/23cf7fa2638943f8140dc95632e578c823d0d0ead0301f0551ea9e6700c6b936) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [544f96f2ea52…](https://stellar.expert/explorer/testnet/tx/544f96f2ea52a87d3f2dd098fb1170a161416087047ed860f0a5dee4c9394f15) | owner 0, artisan 0 | 1100 |
| Foreman validates 90 % with reservations | [eea3ec16ab62…](https://stellar.expert/explorer/testnet/tx/eea3ec16ab6228ccfa4f9f458c090a58d7b5dc9ef0292c3fa1e975b834f26a58) | owner 0, artisan 990 | 110 |
| Foreman lifts the reservations | [58ed61c63516…](https://stellar.expert/explorer/testnet/tx/58ed61c63516ccdcb3583a636fc82c93ffda3fbf9080d8e7b061ca6cf0adbd4f) | owner 0, artisan 1100 | 0 |

## F13 — Site foreman replaced by owner and artisan together

Both sign the new foreman; the former one can no longer validate.

- Expected: artisan paid; the former foreman is refused
- Obtained: balances: owner 0, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCVAACREOFYQDPGRK7BKWUUDB7SQ7OERHC62VCFEBVOJI5XLBUK3DN5V), [token](https://stellar.expert/explorer/testnet/contract/CCHEBQOT2IRMNZYON6CTNAJXT6I3LTUA3MSZSVDBZZGGXEX4I7K2LBAL), [commerce](https://stellar.expert/explorer/testnet/contract/CBMU3ORXPAE3B4WNL7HRKX257MMFCNNLNWOYZDB4MQGMQBFRYSCKYCHI)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [45504eac06c5…](https://stellar.expert/explorer/testnet/tx/45504eac06c50d35e82d15ef26bdeb06d5d63acc7bcd5ad20e0b207804912612) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [bdae5eb8bd9d…](https://stellar.expert/explorer/testnet/tx/bdae5eb8bd9d47af36d7a24c672bd2068c3a4beacb5e48d7610e1c12c0b64ebd) | owner 0, artisan 0 | 1100 |
| Owner and artisan sign the new foreman | [4ca5c826ba34…](https://stellar.expert/explorer/testnet/tx/4ca5c826ba349f1343c1c46802db8b35cccdeb61eebf08bca31283e2a0150186) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [9d5e827660fa…](https://stellar.expert/explorer/testnet/tx/9d5e827660fa89a53b72dd2d1d70d1d73a93b802a32dd982a516e299a852f500) | owner 0, artisan 0 | 1100 |
| Refused: Former foreman tries to validate — A required party did not sign, so the contract moves nobody's money. | [edbc208adc62…](https://stellar.expert/explorer/testnet/tx/edbc208adc6243e35e8fa6f92c9f8e78e70e427949efabc5b5062b321a76d725) | owner 0, artisan 0 | 1100 |
| New foreman validates | [edc0c4064f2c…](https://stellar.expert/explorer/testnet/tx/edc0c4064f2cf8b89a69da726c19a6272240bf6a333385a7a3717db9dca35ae2) | owner 0, artisan 1100 | 0 |

## F14 — Very late signed plan, penalty at its cap

A signed plan of three stages, all declared after every penalty period (20-second periods so the run stays short): each penalty stops at 50 %.

- Expected: on each stage the owner gets the 50 % cap (500) and the artisan the rest (500); 1,500 each in total, bonds back to the artisan
- Obtained: balances: owner 1500, artisan 1800
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAIU6VT344XA3H6DMCZQDH7XY7U6WXCDEKSYBOS6DCQTPWWW3EAS2GOV), [token](https://stellar.expert/explorer/testnet/contract/CDPXS6MZMDMJL6QOSZRQRYDNX63Q64BDNRXIPZQZYJGR5HYRN44FX7UB), [commerce](https://stellar.expert/explorer/testnet/contract/CA6YH6Y3IBG5EO2VSQHHV23KGWZ5B4SLY5SCY5XKSWCTAPDOBLDPACFR)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner, artisan and foreman sign the plan: 3000 locked | [15642d80ec0a…](https://stellar.expert/explorer/testnet/tx/15642d80ec0a7d935965c65c2cb7d824526fd7bdaf1248f96133e3f0ff060c1b) | owner 0, artisan 0 | 3300 |
| Stage 1: declared after every penalty period | [ecc026db69f1…](https://stellar.expert/explorer/testnet/tx/ecc026db69f158c6d455f2c936d2f5d37c58e9b46f37c5194127e05d87507baf) | owner 0, artisan 0 | 3300 |
| Stage 1: foreman validates the net amount, 500 | [6b190292a051…](https://stellar.expert/explorer/testnet/tx/6b190292a051ec0a966615a66f82869f5fc7491b5c46d75ac1654b5f5045ad10) | owner 500, artisan 600 | 2200 |
| Stage 2: declared after every penalty period | [5752655e6999…](https://stellar.expert/explorer/testnet/tx/5752655e6999ccbe5e42520ce4f37ec979b962559860e5c574285e40483d607b) | owner 500, artisan 600 | 2200 |
| Stage 2: foreman validates the net amount, 500 | [7847e9c4d5f2…](https://stellar.expert/explorer/testnet/tx/7847e9c4d5f2ab4a3ca9e57a112c70c96c65cc01155c4025ef6d1e65c9f8351a) | owner 1000, artisan 1200 | 1100 |
| Stage 3: declared after every penalty period | [61c951add088…](https://stellar.expert/explorer/testnet/tx/61c951add088ac5308aefae73355546a5a6757d21c00c8e683f0cc652e460fde) | owner 1000, artisan 1200 | 1100 |
| Stage 3: foreman validates the net amount, 500 | [8e9a1634ea8e…](https://stellar.expert/explorer/testnet/tx/8e9a1634ea8e031ed6377fd8cfdcb35716f2bd0270dd611ce208e809803e106c) | owner 1500, artisan 1800 | 0 |

## D1 — Fake validation

Only the foreman's signature validates: anyone else is refused.

- Expected: refused, nothing moves
- Obtained: balances: owner 0, artisan 0; 1100 still held; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CALJBM6NEO4HCHS6OLLA75VSCWAJS62EJOZUS5OXUHHUBF77R3K34FZN), [token](https://stellar.expert/explorer/testnet/contract/CAEIN6S7GHOY6HVHAHBFGWRMDXRXMC2R4IV53B2UJTY4NRY6U5GDPRRH), [commerce](https://stellar.expert/explorer/testnet/contract/CD2MGO6ALKPMN2LSXLBEOIKOK76FU5NG4MFHOJACNP32GCVJSIHMB7RZ)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [6baca7778772…](https://stellar.expert/explorer/testnet/tx/6baca7778772daae5c6aeb7400ad1fcfa94de25cffc055128321671c9f0b6b28) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [d32825889ebb…](https://stellar.expert/explorer/testnet/tx/d32825889ebb1e91245775b5a5a07aa1bc3c7a78111f594a8c98006c92f22eb3) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [d0bc28d400aa…](https://stellar.expert/explorer/testnet/tx/d0bc28d400aadecb05fb61dcfa445bbfbf14699a618f04de93317a922929b43e) | owner 0, artisan 0 | 1100 |
| Refused: A stranger signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [6f23ad4d1db9…](https://stellar.expert/explorer/testnet/tx/6f23ad4d1db9d578398b8e8271dc9cd7a3b976584da2b2b8366f3f455533a591) | owner 0, artisan 0 | 1100 |
| Refused: The artisan signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [b0dd438e4231…](https://stellar.expert/explorer/testnet/tx/b0dd438e4231497504d46b51288de1247c34591d6718f91f77b5905c8f0602a9) | owner 0, artisan 0 | 1100 |

## D2 — Fraud attempt, then the real validation

After the fake validations the real foreman validates, once.

- Expected: artisan paid exactly once
- Obtained: balances: owner 0, artisan 1100; 3 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBJUVUONCAZDDPJDKUUDSMITTT2Y6AYS4G72S46M43TCU45IH2WRPXQQ), [token](https://stellar.expert/explorer/testnet/contract/CD7JISEBUIBMJECPOILGXDKGMPSGTLRJ3BVNRMRDUYLCU4LXDSAAYXHY), [commerce](https://stellar.expert/explorer/testnet/contract/CDV3PAMTX4TNUMCMG5QVGPTF27J423KGOO6RZU3ZSU3F5U35HVUEHWY4)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [02c4d062aaa3…](https://stellar.expert/explorer/testnet/tx/02c4d062aaa38fcfcad4b206595fc5e9932dd41568773b6ad283555654fd0a9d) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [64371d570b13…](https://stellar.expert/explorer/testnet/tx/64371d570b13a345ca0ff62cae3e1e8167765185e95c542776d9ced4c92f5195) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [905df6f69ed0…](https://stellar.expert/explorer/testnet/tx/905df6f69ed02e13de74e676644dbfb09aa86ee3ca5dc2176bf5dabfd89aa6a7) | owner 0, artisan 0 | 1100 |
| Refused: A stranger signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [a479abc52c9c…](https://stellar.expert/explorer/testnet/tx/a479abc52c9c2bd57bbbe4b8850114af32e123a7c38822bf89251555013dddee) | owner 0, artisan 0 | 1100 |
| Refused: The artisan signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [3485d825f863…](https://stellar.expert/explorer/testnet/tx/3485d825f8636c1e300a55155cc7cc679d209c70a476fb9b44633b0bb313fed8) | owner 0, artisan 0 | 1100 |
| The real foreman validates | [3993dd1620be…](https://stellar.expert/explorer/testnet/tx/3993dd1620be702601587ae9ccdc0ba076a7f71d1cd27df5581f2ad9a31714c5) | owner 0, artisan 1100 | 0 |
| Refused: Validating a second time — The order or the round is not in a state that allows this action. | none | owner 0, artisan 1100 | 0 |

## D3 — Race against the final date

Two orders share a final date: one is declared just before, the other just after.

- Expected: declared too late: refused and refunded; declared just before: paid
- Obtained: balances: owner 1100, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBHNZYS6PUNVRWVWVQKCT6BSW3CB2USNSZPYM3B3RGSNDLJUK2W6LO35), [token](https://stellar.expert/explorer/testnet/contract/CBR6Y2QUTESOBMJT4GJVVLS67IAB2IG33UQEXIMKLVEVR2DHA6UF5T56), [commerce](https://stellar.expert/explorer/testnet/contract/CA3GZD6AUP7UPNP3PERFPTJK4Z4PU6CLKHDHB6RBUCAHLMIIKKOMYA5B)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order A: artisan proposes 1000, bond 100 | [8fc368f60695…](https://stellar.expert/explorer/testnet/tx/8fc368f60695c07d7dd62de191e03794052528ab670b63891b62e75e81cf0c33) | owner 0, artisan 0 | 100 |
| Order A: owner signs, 1000 locked | [44c094bc693d…](https://stellar.expert/explorer/testnet/tx/44c094bc693dbc8b331485b8a130989d53c779811306ddb71cf88edf518dc6c1) | owner 0, artisan 0 | 1100 |
| Order B: artisan proposes 1000, bond 100 | [9ed39936d58d…](https://stellar.expert/explorer/testnet/tx/9ed39936d58d90032e2958bac97620dd83e7ae5f9fb8925f105bea4d86366abd) | owner 0, artisan 0 | 1200 |
| Order B: owner signs, 1000 locked | [5a5a7624e9fb…](https://stellar.expert/explorer/testnet/tx/5a5a7624e9fbe7ac07da98ac290fc5645003070595b7955d2b7ddab24a3f0f64) | owner 0, artisan 0 | 2200 |
| Order B (just in time): artisan declares the work done | [1069c3b48aef…](https://stellar.expert/explorer/testnet/tx/1069c3b48aef9c6cb2f1b665eb9a83463d3dd91467753d6cf725eb4ea4280093) | owner 0, artisan 0 | 2200 |
| Refused: Order A declared after the final date — Too late: the deadline for this action has passed. | none | owner 0, artisan 0 | 2200 |
| Order A: refunded to the owner | [9cac5080d3c3…](https://stellar.expert/explorer/testnet/tx/9cac5080d3c3dc72fb7d69aa8fce69642fa2cf5cff385879d7e1f77c3a4e4e49) | owner 1100, artisan 0 | 1100 |
| Order B: foreman validates | [15cc3d54ef95…](https://stellar.expert/explorer/testnet/tx/15cc3d54ef95ef796048d8a473cecd3ce873caaa31cd3f78d835a8ea0dec0448) | owner 1100, artisan 1100 | 0 |

## D4 — Bot down, a third party calls execute

execute is open to anyone and always does the same thing.

- Expected: same result as with the bot: owner gets 1000 plus the bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCGKMYUY23ZBQJZMJ7CLBA6WAQVV4BERYB2MKOW6RREEVFZ4UJK4A23H), [token](https://stellar.expert/explorer/testnet/contract/CDBOFD2AP23NFF2LYM6MIZUMQPZMSTUBWUJY63O2S5HZXKSNPNNX6PSX), [commerce](https://stellar.expert/explorer/testnet/contract/CAIJWUQXABFGKTUYA3NNFEY4YFRQNPUYJ3KDODH3TFTO6HYTX77EUBZA)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [afdd6665c601…](https://stellar.expert/explorer/testnet/tx/afdd6665c60146c1ba6c4a7d739b280d633da9a8287e00eb50d51f8dd90d7c50) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [00b27be64123…](https://stellar.expert/explorer/testnet/tx/00b27be641231342e33cf2c17820c7182666bbd7d57ec52233ed4a73ee33eca7) | owner 0, artisan 0 | 1100 |
| A third party calls execute | [cd11a539b1df…](https://stellar.expert/explorer/testnet/tx/cd11a539b1dfe7ef4299938997075888cdbf0b5e991df84a2126cef8fd56b890) | owner 1100, artisan 0 | 0 |

## D5 — Bot without funds for fees

The bot cannot pay the network fee: the money stays locked until someone else calls.

- Expected: money stays safe, another caller executes
- Obtained: balances: owner 1100, artisan 0; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDAGAZAO5PRLIPVD6PMKW6LN55SLG22LEQCBFSBFRW5JRMXV5TLXTDXQ), [token](https://stellar.expert/explorer/testnet/contract/CD3JQJ5GAAOTUM6AXBJRYA3RQ2TT6OUWKIFQBOOHLSDEBAGPFQGXHC43), [commerce](https://stellar.expert/explorer/testnet/contract/CCY2JANHOEJUNEITW37JFJVO4JMYOBLJUNI46HWDPHIWRMTZWL4YFYNE)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [b4ae6062b46c…](https://stellar.expert/explorer/testnet/tx/b4ae6062b46cf39c85daa916064c5d6cf08137904ebb36b23382e9acfcedd043) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [fd15230af3ec…](https://stellar.expert/explorer/testnet/tx/fd15230af3ec2e41cb75c475c68d36f52a5eeade44fe009c989b187721bd3b66) | owner 0, artisan 0 | 1100 |
| Refused: The unfunded bot calls execute — This account cannot pay the network fee, so nothing was sent. | none | owner 0, artisan 0 | 1100 |
| Another caller executes | [aef381a65eb0…](https://stellar.expert/explorer/testnet/tx/aef381a65eb028c0f2e4074c087c80d8b9bffc2a942e2065414b173a174d05a9) | owner 1100, artisan 0 | 0 |

## D6 — Avalanche of 25 missed deadlines

25 orders (signed as two plans) miss the same deadline; five third parties refund them.

- Expected: 25 refunds
- Obtained: balances: owner 27500, artisan 0; 25 orders cancelled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAN7P7XD4NA76H7XVBTL6ZN2ICY2Z5275HB67NQLA6FUNTOG3DNDOLIQ), [token](https://stellar.expert/explorer/testnet/contract/CBHHH7I2V2ULG6SZ6W2OHOZKQMY5V34UBNVRKE5IJBH5YR6PO5KGFOGP), [commerce](https://stellar.expert/explorer/testnet/contract/CB5XSRH5M7WQXUURH5YUKHMWAMC5467QOX7GT4CETEDKD5TN4HCNU7NW)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Plan 1: 16 orders of 1000 signed, 16000 locked | [8a4c66231046…](https://stellar.expert/explorer/testnet/tx/8a4c66231046a36e134d0a3581382bc30cbb5affc44aec79e223a499c63f29be) | owner 0, artisan 0 | 17600 |
| Plan 2: 9 orders of 1000 signed, 9000 locked | [618c9b67adcc…](https://stellar.expert/explorer/testnet/tx/618c9b67adcc23aef9d70709458adb9f9494d5bdb7e306c36d9291d86642960a) | owner 0, artisan 0 | 27500 |
| Order 1: refund | [4d18fa6c7c01…](https://stellar.expert/explorer/testnet/tx/4d18fa6c7c01681a19b9d555474b4d9a1ada5b310218d8a65ad2ef92b33f9acf) | owner 5500, artisan 0 | 22000 |
| Order 2: refund | [98aa5a880225…](https://stellar.expert/explorer/testnet/tx/98aa5a880225b4612aacf767dd9b32443c2b220d10ffeee8dfa57fd8376cd6b0) | owner 5500, artisan 0 | 22000 |
| Order 3: refund | [a709ab6988ff…](https://stellar.expert/explorer/testnet/tx/a709ab6988ff4807c91f53ae0a2af81baba37b676d408d4d0c02b09d7fd7cbc7) | owner 5500, artisan 0 | 22000 |
| Order 4: refund | [0149044aea24…](https://stellar.expert/explorer/testnet/tx/0149044aea24e2ef12a8decd3c6eae489776f1cf39dbae993b0f25fddbd05fa6) | owner 5500, artisan 0 | 22000 |
| Order 5: refund | [1979fd272646…](https://stellar.expert/explorer/testnet/tx/1979fd272646047a27832bd9e28fd81d0e6f55c9e988ac400b67f8908b70a011) | owner 5500, artisan 0 | 22000 |
| Order 6: refund | [02c98325f979…](https://stellar.expert/explorer/testnet/tx/02c98325f979ab0fa541c1f3c20d1feb5ff507b93a50d1d8292a2bebab02fb2a) | owner 11000, artisan 0 | 16500 |
| Order 7: refund | [0bd1602213ca…](https://stellar.expert/explorer/testnet/tx/0bd1602213ca933029e3482c2532497e577f03d704b22b1a18ba668a7d641248) | owner 11000, artisan 0 | 16500 |
| Order 8: refund | [1c97dc790ed5…](https://stellar.expert/explorer/testnet/tx/1c97dc790ed5e56261c360f84ba4fe6f68010164610f814ae63e640fdc7d311d) | owner 11000, artisan 0 | 16500 |
| Order 9: refund | [1cd0fd23cbd2…](https://stellar.expert/explorer/testnet/tx/1cd0fd23cbd216c909c5fd1a9e2d553591c0754076325d13fd966199edfc68ff) | owner 11000, artisan 0 | 16500 |
| Order 10: refund | [e931f13769cc…](https://stellar.expert/explorer/testnet/tx/e931f13769ccdaa01048aed3550ac3f2211a8b22edb61e82086af142ec954a8d) | owner 11000, artisan 0 | 16500 |
| Order 11: refund | [cc4a70ec7fc6…](https://stellar.expert/explorer/testnet/tx/cc4a70ec7fc69840f62b0e55cd8defc20e5cde5ca49e7935bb82e087fa63eb38) | owner 16500, artisan 0 | 11000 |
| Order 12: refund | [12841ca611e8…](https://stellar.expert/explorer/testnet/tx/12841ca611e88264285f8e626a032e8e07786cf647a809d048ffe557b30d6417) | owner 16500, artisan 0 | 11000 |
| Order 13: refund | [651b1c6bb42c…](https://stellar.expert/explorer/testnet/tx/651b1c6bb42c036e1b9b8579b83eba9cb770f7088dabe80067fd15ed5da9db20) | owner 16500, artisan 0 | 11000 |
| Order 14: refund | [6d1b66ea7046…](https://stellar.expert/explorer/testnet/tx/6d1b66ea704603a672d7b19524f295b458cf572609e07378ff55630f9aa9e4c8) | owner 16500, artisan 0 | 11000 |
| Order 15: refund | [d42b0ada7c99…](https://stellar.expert/explorer/testnet/tx/d42b0ada7c99af0c14de732de22e97cd5a528933234424237ebd0ce92aec8e55) | owner 16500, artisan 0 | 11000 |
| Order 16: refund | [adaf2e015f07…](https://stellar.expert/explorer/testnet/tx/adaf2e015f07d26a398c5e8c74ff3962ceebeee0a929dfade262cad1faf74019) | owner 22000, artisan 0 | 5500 |
| Order 17: refund | [1aea0028a1a1…](https://stellar.expert/explorer/testnet/tx/1aea0028a1a1350b9ab5c30929f1035bb8b9d4c3f6cec59d5f8a993fca49b3d8) | owner 22000, artisan 0 | 5500 |
| Order 18: refund | [8cbfd3763c34…](https://stellar.expert/explorer/testnet/tx/8cbfd3763c34c77b4f8cddf205811a4c9719558328d650ef48ff946d17147d5e) | owner 22000, artisan 0 | 5500 |
| Order 19: refund | [946224b254f9…](https://stellar.expert/explorer/testnet/tx/946224b254f9e9b89399aeaabb99e0ba9426cbefd362c41cd0e71f1e4a042c38) | owner 22000, artisan 0 | 5500 |
| Order 20: refund | [4e9e7ec965b5…](https://stellar.expert/explorer/testnet/tx/4e9e7ec965b5bac74361eab7f03bbc7e6c91282a6a9f8a80ee27861c90aa5a6b) | owner 22000, artisan 0 | 5500 |
| Order 21: refund | [2c72c1b13f2e…](https://stellar.expert/explorer/testnet/tx/2c72c1b13f2efcf6b509dee4c1386d755517f4da5fad1cbd9399d905cb2bb547) | owner 27500, artisan 0 | 0 |
| Order 22: refund | [ff81efe74111…](https://stellar.expert/explorer/testnet/tx/ff81efe7411148b5f476dec3877c949874f0772bc01772fa09e73955095e676e) | owner 27500, artisan 0 | 0 |
| Order 23: refund | [af941a86b81d…](https://stellar.expert/explorer/testnet/tx/af941a86b81d1f2860daeff6564228ad840e4b3e9e55ede28abdc0c4aa90808f) | owner 27500, artisan 0 | 0 |
| Order 24: refund | [a59f0b46bc87…](https://stellar.expert/explorer/testnet/tx/a59f0b46bc8718f25c5f0704b6c088d17ce7166b08f3d925f14f9163bf93d9f6) | owner 27500, artisan 0 | 0 |
| Order 25: refund | [cc595fee35e8…](https://stellar.expert/explorer/testnet/tx/cc595fee35e8f60588532f2516ff4f817ce83ecb3f81712b731e23de3c9b6194) | owner 27500, artisan 0 | 0 |

## D7 — Contest then agreement

The contested money stays locked until owner and artisan both sign a split.

- Expected: artisan 700, owner 300 (bond back to the artisan)
- Obtained: balances: owner 300, artisan 800
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDCML6XYNZSX4EDJQ552PZL5VCJW3RRA7B5MWAMACWD6WQOG37ZJHN2L), [token](https://stellar.expert/explorer/testnet/contract/CAWL7CC4DK4YDGFKKYFEZ56X4OLOMH26AXOSY4NPMDV22UJUWIVRAZ7W), [commerce](https://stellar.expert/explorer/testnet/contract/CCN5EDKLIWHUTPZG3PCCK7KMHNURMYMHVTZE5TJ66GLGGB5WIG3CPS3J)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [f31cf769fd55…](https://stellar.expert/explorer/testnet/tx/f31cf769fd5582f64ba14ee8dc0538f8280d3cd8cfb0852356361063bbec7c64) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [24b5e29c079f…](https://stellar.expert/explorer/testnet/tx/24b5e29c079ff704352e7700a9ab8c84f507db8234b564c5560116c06a0f6b78) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [4abf11812e83…](https://stellar.expert/explorer/testnet/tx/4abf11812e83dca7839c043f4fa98e59922d84b0e99d5a55390133ad94cdba79) | owner 0, artisan 0 | 1100 |
| Foreman validates | [5f52c583640c…](https://stellar.expert/explorer/testnet/tx/5f52c583640c9c3905fca9b9a5c3a1c2ffa5f5e015e4bb9557aab78780037abf) | owner 0, artisan 0 | 1100 |
| Owner contests | [83ad8ac9944f…](https://stellar.expert/explorer/testnet/tx/83ad8ac9944feb815e2c67f598ed28b926705d316b7620d9a5b1c22cb449177e) | owner 0, artisan 0 | 1100 |
| Both sign a 700 / 300 agreement | [bce21888e040…](https://stellar.expert/explorer/testnet/tx/bce21888e040b422c388b3d996862102379e5f725fb5f633abc9e92824c371be) | owner 300, artisan 800 | 0 |

## D8 — Blocked after validation, no agreement

No agreement: after the blocking delay the foreman's last word, a validation, applies.

- Expected: artisan paid once the blocking delay is over
- Obtained: balances: owner 0, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAQL4VTFNVC7UZRAD6IWYSXSOZOQFOVPCESHLEAFMPUAQ64QLT7CGBDY), [token](https://stellar.expert/explorer/testnet/contract/CAV6YN4I6XSR6ENXGB4AW62SR4FNVBF4SJUOI6P6EJ2OBEV6FRVWT2XY), [commerce](https://stellar.expert/explorer/testnet/contract/CAZ3UHHXAL4ORUOXZKWQIJ7ZEL6XVN37WLFDQASE5EBTQ62EJRIANPE3)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [3f21e89ee2d5…](https://stellar.expert/explorer/testnet/tx/3f21e89ee2d58063993f2109a853e96d96f43ea4b562529422eea5ab28e4623f) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [dbc4997df970…](https://stellar.expert/explorer/testnet/tx/dbc4997df970e8fd1b260f588308b7f70b67204c9112a9ae02c3bb679a02c845) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [280bc9df5a41…](https://stellar.expert/explorer/testnet/tx/280bc9df5a41fa4cd6f7f78ea106f37a202613d21067d8df6fa66c14c3aea7e5) | owner 0, artisan 0 | 1100 |
| Foreman validates | [ca24efaa5822…](https://stellar.expert/explorer/testnet/tx/ca24efaa582231d07de9c125b260ac58b9b2ce040b1ccd85f07be97e610a59f8) | owner 0, artisan 0 | 1100 |
| Owner contests | [16e8cf38c2da…](https://stellar.expert/explorer/testnet/tx/16e8cf38c2daea0879a79bfd92980b48c37a6b8e81e548c8e600359a474e6e22) | owner 0, artisan 0 | 1100 |
| Refused: Execute during the blocking delay — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Third party resolves the block | [e42c570c1bc8…](https://stellar.expert/explorer/testnet/tx/e42c570c1bc8bced7a427558ba149e533ac924846072a2f3a4589632e22e620f) | owner 0, artisan 1100 | 0 |

## D9 — Foreman refuses the work, no agreement

An explicit refusal applies after the blocking delay: the owner gets the money and the bond.

- Expected: owner gets 1000 plus the 100 bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CADPBHB2ESNMHYJEJKS67SXVTZTCJFDDSG76QG3XIKW53KNYC5FYYXN6), [token](https://stellar.expert/explorer/testnet/contract/CDBN24UGMPIBZOSUOJO2PSAYJXNGHRJDTK6C2IYPXMZCBAENXQXGNQEB), [commerce](https://stellar.expert/explorer/testnet/contract/CCA47UI6ZBVJVNTKUCSIOYFCKETWCNNGZTS4W533BBFCVBTOHSBFVBXS)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [04adc21d3fd4…](https://stellar.expert/explorer/testnet/tx/04adc21d3fd4dc1923b1e5c0c9e2f93abc722d05500d6a66af79411847611920) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [d8559f9aeeeb…](https://stellar.expert/explorer/testnet/tx/d8559f9aeeebbc7569893d48cddd9a11b360c47b025094d7346dbcd2fa66e1e4) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [e754174f7a0f…](https://stellar.expert/explorer/testnet/tx/e754174f7a0f8e7417a5570200a35f016a452ec3763fefe474d60833180cf666) | owner 0, artisan 0 | 1100 |
| Foreman rejects the work | [5c4810b3d1c6…](https://stellar.expert/explorer/testnet/tx/5c4810b3d1c66f14315737b332741a0917789b950fa461333801b2900c34048f) | owner 0, artisan 0 | 1100 |
| Third party resolves the block | [d93a11cbee76…](https://stellar.expert/explorer/testnet/tx/d93a11cbee76173e05480650ea5a00cac84420bc5afdde8044f6f44e8b7f4f47) | owner 1100, artisan 0 | 0 |

## D9 bis — Silent foreman

A foreman who never answers means the contract did not work: each side takes back its own.

- Expected: each takes back their own: owner 1000, artisan the 100 bond
- Obtained: balances: owner 1000, artisan 100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAR5J646WAN33VDCWEIRBTMOU2WMMVDSO6S6UZDEHU2SQNDZNUDQ623M), [token](https://stellar.expert/explorer/testnet/contract/CDKXRDF3LT2IZCGBBTXP3MPXS2U5K2EATS23NYOG56AC5Q53CP53BWT4), [commerce](https://stellar.expert/explorer/testnet/contract/CDRRNYK3YSPHRMYUVFWZPCE4YVAYFDSTCDYNJ2MH6YBCDKI4ZZEM6JFP)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [6e14c0df9286…](https://stellar.expert/explorer/testnet/tx/6e14c0df9286528d9bca14f9e53039b9afa139130268627d6122e16c954ee277) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [8aec8453fc31…](https://stellar.expert/explorer/testnet/tx/8aec8453fc314bda8634a25b80b86d3312d6c0698d886112cafca222b7dc01f1) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [47a77d90d126…](https://stellar.expert/explorer/testnet/tx/47a77d90d12627b5e408dabca381fc73c96be94dc463bfccd1cf25c723d80a78) | owner 0, artisan 0 | 1100 |
| Refused: Execute while the foreman may still answer — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Third party resolves the block | [569b1863dac1…](https://stellar.expert/explorer/testnet/tx/569b1863dac1e25776850a8e74338ac47c0492c143a16bca91c4037be3503255) | owner 1000, artisan 100 | 0 |

## D10 — Too early or twice

execute is refused before the date and has no effect afterwards.

- Expected: refused before the date, no effect after
- Obtained: balances: owner 1100, artisan 0; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDXCOOHPCSPSIBWAJROJDIS5IZPZZ5Y7APTSWKUVX3XAWSSDLQ3TSEJA), [token](https://stellar.expert/explorer/testnet/contract/CB2EZLZZVCHYAKBVJZ25OP77VUFSMO7UAXJRRYYXRA6AJWVCXFGCHPSK), [commerce](https://stellar.expert/explorer/testnet/contract/CD37V2EDRV4NO74FNDWL5V7FKD4DZAECFNXBQMQDECA2GJCU3FY7LFTV)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [8b48f93ee19a…](https://stellar.expert/explorer/testnet/tx/8b48f93ee19a1343b166d765774c0a4fb9b942fc847c709722f8ea4a0ae72ffe) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [0b0bd5a62311…](https://stellar.expert/explorer/testnet/tx/0b0bd5a623113de4a1985654a0b7acd5bd082c1708fda4d90f7f6b55457acb74) | owner 0, artisan 0 | 1100 |
| Refused: Execute before the deadline — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Execute once due | [2c22c2637aa4…](https://stellar.expert/explorer/testnet/tx/2c22c2637aa490da84935566a5ef4cd41aa3c9fb0265b93574a92fb6a88548b4) | owner 1100, artisan 0 | 0 |
| Refused: Execute a second time — The order or the round is not in a state that allows this action. | none | owner 1100, artisan 0 | 0 |

## D11 — Owner tries to take the locked money back

Before the deadline the owner can neither execute nor sign a refund alone.

- Expected: refused, money stays locked
- Obtained: balances: owner 0, artisan 0; 1100 still held; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCTC5Z2MR3NG5N62FRG4DICZRM5UKNOTO64PVLY5HOVLDCIQVXLVRKGA), [token](https://stellar.expert/explorer/testnet/contract/CC7YR5X4OYQYBNCEPI4T6Y2DO5W5TGOS5G6SSDEMMDPH3HIXNMZVVVZM), [commerce](https://stellar.expert/explorer/testnet/contract/CAS7CSUINASK6UDJPX27MCJKPZT3MAOE7CPVMNQHBQA3GECQ53K36TLV)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [d1af6140557b…](https://stellar.expert/explorer/testnet/tx/d1af6140557bc81df65999761455eb44a1b76fc809f8630abad6d235b1ca4aed) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [20c475d3b5a8…](https://stellar.expert/explorer/testnet/tx/20c475d3b5a89871a2d6042cd898741f52272308bc5a70511b8669a376718077) | owner 0, artisan 0 | 1100 |
| Refused: Owner calls execute before the deadline — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Refused: Owner signs a full refund alone — A required party did not sign, so the contract moves nobody's money. | [f0774cf20d23…](https://stellar.expert/explorer/testnet/tx/f0774cf20d235aa05b925d4db48001ea025ae320c1f7cb2072c5cd68ffcd467a) | owner 0, artisan 0 | 1100 |

## D12 — Advance then default

An advance larger than the bond is at risk, and shown before signature.

- Expected: owner gets 700 plus the 100 bond; 200 are lost, as shown before signature
- Obtained: balances: owner 800, artisan 300; 200 at risk, readable on the chain before the owner signs
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCKLIKRAXTA4X7AIOWVX4WOXD2OWQGEZC4MCWGT5T52N4WEBECXSNLEI), [token](https://stellar.expert/explorer/testnet/contract/CBMWO7MRO2OPPXQZGFZ7RMCNOTEV5YD4X3XN3WWYHYF6DILUKDCJZXQP), [commerce](https://stellar.expert/explorer/testnet/contract/CA4N3AWVSXA6MU7OGSEXQBLXF7ZGIEIPQMMGKHDQN33CVN6AY4TVCYUT)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [168152264e6c…](https://stellar.expert/explorer/testnet/tx/168152264e6cb00fd880c16623ce7a96a708950e39cc96d386fae81fc9bb4674) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [454dd0853894…](https://stellar.expert/explorer/testnet/tx/454dd08538947cedc65486a704c108983ace87568f606ae1ff7580bf1ce8685e) | owner 0, artisan 300 | 800 |
| Third party calls execute | [367a41328be7…](https://stellar.expert/explorer/testnet/tx/367a41328be7db6d785a20ecd1872f60bc108a920bddd18ed10ccae6edfb6070) | owner 800, artisan 300 | 0 |

## D13 — Reservations never lifted

The part under reservation, and its share of the bond, go back to the owner.

- Expected: artisan 900 plus 90 of bond, owner 100 plus 10 of bond
- Obtained: balances: owner 110, artisan 990
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDNCPJO5P4OILNOB4KBKJL6I4FV7VBEXPTAC6FRQF2CBSWZG2K2XR2DP), [token](https://stellar.expert/explorer/testnet/contract/CBVL3RZ2RX7ZBOUFET5DLHD4MPVLR3KVABI2EY6NZCOCCX7YFHMIHQWR), [commerce](https://stellar.expert/explorer/testnet/contract/CCTOTDJTZXF2YMVCB7HJFRC4R2GQ732SLTSOWX7QAYSXKIWP3GKB77LZ)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [83e307202b7c…](https://stellar.expert/explorer/testnet/tx/83e307202b7c287c7509067b204dc1765fed77d5b0672714b6491f618bc62116) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [f1b87a38d8c4…](https://stellar.expert/explorer/testnet/tx/f1b87a38d8c4e346dd165a5752c9b12572df6a3f12edbd5192632cbdf4f40864) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [f86bdb11c4f3…](https://stellar.expert/explorer/testnet/tx/f86bdb11c4f338e81071aee3e82f964fda7137c6e67d4353ad7bffb2cb7de7cb) | owner 0, artisan 0 | 1100 |
| Foreman validates 90 % with reservations | [b2f512817167…](https://stellar.expert/explorer/testnet/tx/b2f512817167b621e3f9bebc623017c360a42c09fe038f30f1009353c9203b40) | owner 0, artisan 990 | 110 |
| Third party resolves the block | [543feeaeb09f…](https://stellar.expert/explorer/testnet/tx/543feeaeb09f66bdfa3a9fe853fe9aac32efe0ca02331fb77f46a9b423125a4d) | owner 110, artisan 990 | 0 |

## D14 — Unilateral foreman replacement

Neither side can change the foreman alone.

- Expected: refused
- Obtained: balances: owner 0, artisan 0; 1100 still held; foreman unchanged; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAJ6SQ7YL2UP23NPNXVICU3SOJAQKAGVJ7K4TG22DEGL3NWL42YGZFCG), [token](https://stellar.expert/explorer/testnet/contract/CAKZ63NMHHHT3DLMCYK5U65LWO5C5PE6262FKHQSDIVMNLVTESRWIEQ7), [commerce](https://stellar.expert/explorer/testnet/contract/CA3NXYHYERRKUZL5E2AHXY3SGSL6WBPAYVM5RRG2USF2QVGEMKBDODFG)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [b1309df76714…](https://stellar.expert/explorer/testnet/tx/b1309df76714cff3ecf274efe33173b1493c6bcce5b9f1db93dc86b317371491) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [864230c2ebec…](https://stellar.expert/explorer/testnet/tx/864230c2ebec943a5f53e2a5ff3565a79467c50c58c052faa2496b26da62a264) | owner 0, artisan 0 | 1100 |
| Refused: Owner alone replaces the foreman — A required party did not sign, so the contract moves nobody's money. | [6d4bfe52d68f…](https://stellar.expert/explorer/testnet/tx/6d4bfe52d68f24ad023e163224de02cf920d33bb2a52426f7ea5ea33acb913c3) | owner 0, artisan 0 | 1100 |
| Refused: Artisan alone replaces the foreman — A required party did not sign, so the contract moves nobody's money. | [84f40b160a45…](https://stellar.expert/explorer/testnet/tx/84f40b160a45dc331d769659fb594973d86ae3dc6af640d204b9ba8da69bfe72) | owner 0, artisan 0 | 1100 |

## D15 — Defect found during the warranty

The foreman blocks the retention; without agreement it goes back to the owner.

- Expected: retention blocked, then back to the owner without agreement
- Obtained: balances: owner 50, artisan 1050; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCKUCESZ553WDM3V6GAMGCICENESQ7HEX2S74GOVEJNJIXAM5DFBG5M6), [token](https://stellar.expert/explorer/testnet/contract/CBNGMVAU4LTHU2Q7XNV6BV7L6XRHNYNCEEGVJKLIL5OD6WINSEL373KA), [commerce](https://stellar.expert/explorer/testnet/contract/CABANKO5HRFJVL3YOTTWP27HEH7BHC7JDVPF4HXJC5G7UIEIHPCK5XVR)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [aabb81d99d24…](https://stellar.expert/explorer/testnet/tx/aabb81d99d24805d9df1ccf1d40ccd28720738d93af2dda1f6f6a7897cfe0f8d) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [75d95d5fa178…](https://stellar.expert/explorer/testnet/tx/75d95d5fa178fd648992361f2f9d51b8944f2e214f7db7b8a49f38b12de49c77) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [819bdc0a7ce6…](https://stellar.expert/explorer/testnet/tx/819bdc0a7ce6be5538cc1ae4979e2b4d2838fa8b41719413bed0e8733d7001a2) | owner 0, artisan 0 | 1100 |
| Foreman validates | [ac2dfa41ae4a…](https://stellar.expert/explorer/testnet/tx/ac2dfa41ae4a64d01bcbd07d192474c277cfb240c442bf65d5dd87f9a70f8b5c) | owner 0, artisan 1050 | 50 |
| Foreman reports a defect | [2a970e55d2e8…](https://stellar.expert/explorer/testnet/tx/2a970e55d2e8455410115370e9ad39fb5b12e6ca58112a27282687a86d7d20eb) | owner 0, artisan 1050 | 50 |
| Refused: Execute at the end of the warranty while a defect is open — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 1050 | 50 |
| Third party releases the retention to the owner | [b931bd6207c7…](https://stellar.expert/explorer/testnet/tx/b931bd6207c7c8fbe922acd110a8c12da2f9ad3314fae854b8f6873c651fef80) | owner 50, artisan 1050 | 0 |

## C1 — Regular check-ins up to the cap

Time is paid while check-ins last; 5 % is kept for a warranty.

- Expected: artisan paid the full 600, retention after the warranty
- Obtained: balances: owner 0, artisan 600
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDLUAEY4QGOOE7TNYHAWBAZUT2JYWTV4EA44EYDMDSOMXZFSEY4XOAG5), [token](https://stellar.expert/explorer/testnet/contract/CD2GSVXP4VL54WC6AXVY5ZRUJ552RLBDZ2227S5VEKLXK2U5S5VROOD3), [commerce](https://stellar.expert/explorer/testnet/contract/CBIHVNII2HPYR4T6WARIKQVVOZD4UTWUPGPGXDOHQGA25TDFPLIC73WY)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 600 locked, 5 per second | [877d0f5743af…](https://stellar.expert/explorer/testnet/tx/877d0f5743afed8e7a86516656585351fd15a3bc0adc5005bec2c1dc1eee4a85) | owner 0, artisan 0 | 600 |
| Artisan checks in | [1d0debdad580…](https://stellar.expert/explorer/testnet/tx/1d0debdad58016672655ce36aba26a8107fbad68c2331df4b6ff470c803af33f) | owner 0, artisan 0 | 600 |
| Artisan checks in | [12c2997bf3d9…](https://stellar.expert/explorer/testnet/tx/12c2997bf3d9cabd1ea1b36ee7f73360ebc4bc98496538a22b03a76ac069cefe) | owner 0, artisan 0 | 600 |
| Artisan withdraws what is earned, minus retention | [510bf5d3d1bd…](https://stellar.expert/explorer/testnet/tx/510bf5d3d1bd524868943ee8ad9e641864cc09f1e39487662f82e6242dd6c3e8) | owner 0, artisan 190 | 410 |
| Artisan checks in | [77acd90355bb…](https://stellar.expert/explorer/testnet/tx/77acd90355bb5ac34cab912017fe48c2abba286e74bb95b06ce8bb938ca40a5a) | owner 0, artisan 190 | 410 |
| Artisan checks in | [57e82337aec1…](https://stellar.expert/explorer/testnet/tx/57e82337aec17e7c25139979259a28c463ebcd60614f032baaf4f4480098a56d) | owner 0, artisan 190 | 410 |
| Cap reached: third party closes the stream | [07952bd4d6f7…](https://stellar.expert/explorer/testnet/tx/07952bd4d6f740d4c7f6fdd95b9a92cbe10a0834a9e9d664dd78d4d0c1af923f) | owner 0, artisan 570 | 30 |
| Third party releases the retention | [427861ecc4fc…](https://stellar.expert/explorer/testnet/tx/427861ecc4fc36b8e76562646cbbe8bff828567498032305313ea15d02c698fb) | owner 0, artisan 600 | 0 |

## C2 — Artisan stops checking in, owner stops

One check-in covers one window: that time is paid, not a second more.

- Expected: artisan paid up to the end of the last window (150), 750 refunded
- Obtained: balances: owner 750, artisan 150
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA2JJMVRQQRYAXN3CJGNTLRREG3MUFGK33YEKPVZ3KUK6XNDOM4WDMMS), [token](https://stellar.expert/explorer/testnet/contract/CB2GGD5GPCDVGYIWMZSBX4IVT4N6XUS5LACQNTOD4EYCLSXYZEN7ULCW), [commerce](https://stellar.expert/explorer/testnet/contract/CCZGU7MJLZR2MX7KITAEJIOGRRCTGYJS6H3BGXZBR62HQ5NDXNETTAA4)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [a1530c710a8f…](https://stellar.expert/explorer/testnet/tx/a1530c710a8fd588002fafa476092a7819b8b904c3d6bdf36c6cedbd6cb5f023) | owner 0, artisan 0 | 900 |
| Artisan checks in | [50b80f9a8b31…](https://stellar.expert/explorer/testnet/tx/50b80f9a8b310fadd8ee2acb8eaf650f8ee1f1cd357389a3f95660cbcafb8885) | owner 0, artisan 0 | 900 |
| Owner stops the stream | [61906d62788a…](https://stellar.expert/explorer/testnet/tx/61906d62788a6a72bc43ba0f96115cf011d7424304df7841217a997c7b254c31) | owner 750, artisan 142.5 | 7.5 |
| Third party releases the retention | [b64a8f0817a1…](https://stellar.expert/explorer/testnet/tx/b64a8f0817a18799ebb805911a8902c191e8fba26711d647d0c9954d16f64751) | owner 750, artisan 150 | 0 |

## C3 — A second artisan takes over

After the first one stops, the owner takes back the remaining 750 and a new stream pays another artisan from it.

- Expected: new stream on the remaining 750: each artisan paid 150, owner gets 600 back
- Obtained: balances: owner 600, artisan 150, second 150
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCREMZBR7QJLUBADKWI6RNVQLWR2KDNLQYOQ3RRQJILDZDZR64RS7Y73), [token](https://stellar.expert/explorer/testnet/contract/CD7JLHY27QVSNZ4PD6MPVHWNDF7QPDG7X3MGVWQ7YWJN5Q5ODSQ5AEWL), [commerce](https://stellar.expert/explorer/testnet/contract/CDOGZSGYFZOTCREXR546X3ZQ5TM3ULIQLVUUGTAGDYYICMXQEG5JHX2S)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [8b78e16d0ef0…](https://stellar.expert/explorer/testnet/tx/8b78e16d0ef0041a3c1b7360eecbf238476adfa1345d46f7c9620d436ed78a9e) | owner 0, artisan 0, second 0 | 900 |
| Artisan checks in | [21e68c20669c…](https://stellar.expert/explorer/testnet/tx/21e68c20669c819332fa309421300137db1105160b6ba623619ee4edf0cb8e49) | owner 0, artisan 0, second 0 | 900 |
| Owner stops the stream | [d3b34842e4ec…](https://stellar.expert/explorer/testnet/tx/d3b34842e4ec199223878296b2ae100026c8792b1e7d393f905293745d6a2309) | owner 750, artisan 142.5, second 0 | 7.5 |
| Owner takes back the remaining 750 | [dee11d36fc5e…](https://stellar.expert/explorer/testnet/tx/dee11d36fc5e31c2c56e1031441cfdb3381c4127d22aa302ef1430a3dc468c87) | owner 0, artisan 142.5, second 0 | 7.5 |
| Owner and artisan open a stream: 750 locked, 5 per second | [429aa0d7a701…](https://stellar.expert/explorer/testnet/tx/429aa0d7a701abfcd9ae4fd8e5f23096ca4dbeabc5491610954a72bcf4112c8e) | owner 0, artisan 142.5, second 0 | 757.5 |
| Second artisan checks in | [5287c058d293…](https://stellar.expert/explorer/testnet/tx/5287c058d293e7a7b9df0026de92b429689b5a57a6c220e2d6c5ac9a10255019) | owner 0, artisan 142.5, second 0 | 757.5 |
| Owner stops the stream | [eb1e2f0957bc…](https://stellar.expert/explorer/testnet/tx/eb1e2f0957bc4bb497a4eaa68e2875994e64d08058b595c926b9e76d971de8d5) | owner 600, artisan 142.5, second 142.5 | 15 |
| Third party releases the retention | [3ec2a218e73d…](https://stellar.expert/explorer/testnet/tx/3ec2a218e73d90b24a8fc97d0c54dadd5f1d4712682d4e06ac10595e54571d6b) | owner 600, artisan 150, second 142.5 | 7.5 |
| Third party releases the retention | [640b43d25894…](https://stellar.expert/explorer/testnet/tx/640b43d25894988e27ff2619fe6f56da386c9a803cb3c720e2b292c3c4c38f82) | owner 600, artisan 150, second 150 | 0 |

## C4 — Stopped midway

The owner stops during a window: what is earned is the artisan's, the rest comes back.

- Expected: earned amount to the artisan, the rest to the owner
- Obtained: balances: owner 775, artisan 125; 25 paid seconds at 5: artisan 125, owner 775
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD3ZMXBFCFTRFKJRE4WFUUNB4GW7BQX43HUGWEMAIW2QUSAKSDP535LS), [token](https://stellar.expert/explorer/testnet/contract/CBFZNIOPGA7IFZK4SPD4HEUDXIZPO7AOY4N6ASCCGDTN52KPEIWXSENK), [commerce](https://stellar.expert/explorer/testnet/contract/CDJMUE2ZZM2ILFYY4TACDY4O2ZHHNRQWUP6GL7O7ALXT7FVCDLCIJCRH)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [d91009f849f7…](https://stellar.expert/explorer/testnet/tx/d91009f849f705c05c72883218af053f86f742a9b8e0983fd308105246c65474) | owner 0, artisan 0 | 900 |
| Artisan checks in | [df8d71e4bda0…](https://stellar.expert/explorer/testnet/tx/df8d71e4bda06e395122442d4076044302272465616fc2990dd4a3bee3c04834) | owner 0, artisan 0 | 900 |
| Owner stops the stream | [1773c8342a0b…](https://stellar.expert/explorer/testnet/tx/1773c8342a0b6a6501f48cc41a2c77d59dd23bdf16f117d37557646bdf89c748) | owner 775, artisan 118.75 | 6.25 |
| Third party releases the retention | [c1a7c5b91c08…](https://stellar.expert/explorer/testnet/tx/c1a7c5b91c08aa718297798bc7d2ce2bec9edc0427fce748239d502d3c568af1) | owner 775, artisan 125 | 0 |

## C5 — Owner pauses for too long

Past the allowed pause the artisan can stop himself, with the same split.

- Expected: artisan stops the stream himself, same split
- Obtained: balances: owner 800, artisan 100; 20 paid seconds at 5: artisan 100, owner 800; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBJPWM6BDGD2EIDMVY6TDO6SZHFVVIKA7AADDRB3PMS4IXRQH5D4RXQL), [token](https://stellar.expert/explorer/testnet/contract/CAV3E6QDB4R5JIOPUFIBU7IM622YHRAL2Q2Z4IKTO4HHLGCB76FM5PBR), [commerce](https://stellar.expert/explorer/testnet/contract/CAKUMY5IL5WQISIN56AWBGS4U2NLB7E4WQI6Q2YGYIH7PTTLEVCFJ3J5)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [070067c01c87…](https://stellar.expert/explorer/testnet/tx/070067c01c87256288793726e629f88a23e91426bd0b479dc1222df745d946a6) | owner 0, artisan 0 | 900 |
| Artisan checks in | [418410359280…](https://stellar.expert/explorer/testnet/tx/418410359280e0dec53fc1e62555c3d8115afa1ba1050e7c8112f6552d74a67d) | owner 0, artisan 0 | 900 |
| Owner pauses | [eea365425666…](https://stellar.expert/explorer/testnet/tx/eea365425666ef0e489ce98d5ae4df5d1008fa96b3bf5342793cb8ece152ed30) | owner 0, artisan 0 | 900 |
| Refused: Artisan stops within the allowed pause — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 900 |
| Artisan stops the stream | [bad9dc4997f9…](https://stellar.expert/explorer/testnet/tx/bad9dc4997f924193200052ec945e251e64a95bb934d7a6fb6cc7fb119a99849) | owner 800, artisan 95 | 5 |
| Third party releases the retention | [051ad820b6ee…](https://stellar.expert/explorer/testnet/tx/051ad820b6ee8cb7901abdbe196f0c49159abaaefb5055aa592a9fc55f703b64) | owner 800, artisan 100 | 0 |

## C6 — Check-in, withdrawal or stop by the wrong person

Each action belongs to one party.

- Expected: refused
- Obtained: balances: owner 500, artisan 100; 20 paid seconds at 5: artisan 100, owner 500; 4 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA4VNBWE5SVY64OAYOTQIGP4M2R5BRHIEZSU3SH3HY3LMH6SSV3ZGLL7), [token](https://stellar.expert/explorer/testnet/contract/CDTEUCSMBY5HZDWPOQNALEB36BQ4YNXJ63UW5FL4LHGBP57Z4DEEF7DY), [commerce](https://stellar.expert/explorer/testnet/contract/CC4TPFYZ4BP23VECGQYUYEDSX5D7OM6EFDS4OBQLUSSUSDZFEGZEUVGK)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 600 locked, 5 per second | [a3ebe6479fe5…](https://stellar.expert/explorer/testnet/tx/a3ebe6479fe50784a35c4f970e2d5e758a4cb742289afbd43a884125252add00) | owner 0, artisan 0 | 600 |
| Refused: Owner checks in instead of the artisan — A required party did not sign, so the contract moves nobody's money. | [909aea907fd6…](https://stellar.expert/explorer/testnet/tx/909aea907fd61165619e810a9a300926a6bb24adb078aa7aa87c6563654dba6e) | owner 0, artisan 0 | 600 |
| Artisan checks in | [4c0a184912fc…](https://stellar.expert/explorer/testnet/tx/4c0a184912fccc1e2d9dfb5990b5883e6fd4460a0dc2f4a5d1409ade19106b56) | owner 0, artisan 0 | 600 |
| Refused: A stranger withdraws — A required party did not sign, so the contract moves nobody's money. | [06d9130120e8…](https://stellar.expert/explorer/testnet/tx/06d9130120e8c4c4202b15c1afda0f57977a08977735779d2fd54a73d6256e64) | owner 0, artisan 0 | 600 |
| Refused: A stranger stops the stream — This account is not allowed to do this. | none | owner 0, artisan 0 | 600 |
| Refused: Artisan stops without a pause — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 600 |
| Owner stops the stream | [bdecdd6b994d…](https://stellar.expert/explorer/testnet/tx/bdecdd6b994d33985af439fe326f5366da6c41bf2186ef501ca942f01db155ab) | owner 500, artisan 95 | 5 |
| Third party releases the retention | [6546590c9b86…](https://stellar.expert/explorer/testnet/tx/6546590c9b86ab9cf887ba9cf0ac50900852ee2eb17f7553a29ca60e9c8196ca) | owner 500, artisan 100 | 0 |

## B1 — Debt loop A to B to C to A

Each owes the next 1000 and nobody has money: the loop cancels out.

- Expected: everything settled with no money
- Obtained: balances: a 0, b 0, c 0; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA4TRPG74KOPS6KCMJTIMCLPAFBVAG7GSETKV5INFOSWBTNPMWZU5OXE), [token](https://stellar.expert/explorer/testnet/contract/CANACL2SCX4G7TBVYGF24RWREPRLTN2YM5MTYCCQSDFSRBIITSRYH5XG)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a records a debt of 1000 to b | [499b80f8cc3d…](https://stellar.expert/explorer/testnet/tx/499b80f8cc3dc6aade8089e061ba84c560963feb79fc144f7a222c0567bda89c) | a 0, b 0, c 0 | 0 |
| b records a debt of 1000 to c | [53ebc0db4c72…](https://stellar.expert/explorer/testnet/tx/53ebc0db4c7249834315dc00ee6c91d54dc9a4b263e9089693226a3fa05787df) | a 0, b 0, c 0 | 0 |
| c records a debt of 1000 to a | [d882e18f6886…](https://stellar.expert/explorer/testnet/tx/d882e18f6886edab57617829730a333a98a5d8e63812355f044de17ecdce35ff) | a 0, b 0, c 0 | 0 |
| Round closed: everyone is solvent | [f57322d8432c…](https://stellar.expert/explorer/testnet/tx/f57322d8432cf6c3a733cc9558fe2614c642749294261736d9015b55ab403964) | a 0, b 0, c 0 | 0 |

## B2 — Only the difference moves: 1000 against 800

A owes B 1000, B owes A 800: 200 are enough.

- Expected: 200 move
- Obtained: balances: a 0, b 200; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD2FJMSTZXWW5ICURU7XPKLLV4TFHWO6S6675RV76PJWELRJYD7HWRTT), [token](https://stellar.expert/explorer/testnet/contract/CCKMK3TFY4GPJ3TWSISWZMRWWITPVGGZER776R35IEGWGVXQKKMS2UDR)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 200 | [28d34decbf50…](https://stellar.expert/explorer/testnet/tx/28d34decbf50d609acf3aaf639eae67941ed1c512792e5d537d587d3a49ed4d1) | a 200, b 0 | 0 |
| a records a debt of 1000 to b | [286e4a8e83d3…](https://stellar.expert/explorer/testnet/tx/286e4a8e83d374aec56aabfe07d37ed590ed73ffcdfdb906a08eeee329a0f9fb) | a 200, b 0 | 0 |
| b records a debt of 800 to a | [7e8a2f98953c…](https://stellar.expert/explorer/testnet/tx/7e8a2f98953c42017e1f235204aac250cb4e55a50f5ed4a2c5a8fe698ad17fb8) | a 200, b 0 | 0 |
| Round closed: everyone is solvent | [8e3c91e1873f…](https://stellar.expert/explorer/testnet/tx/8e3c91e1873f0342145f28c42fe1af996f0b889b093c08f5551bef5eaf0f3eaa) | a 0, b 200 | 0 |

## B3 — Timber pilot case

46,000 of invoices and 11,000 of cash: paying everything or nothing settles 0, largest first 9,000, the solver 22,000.

- Expected: 0, 9000, 22000 with the solver
- Obtained: balances: joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000; 2 invoice(s) still open; all or nothing 0, largest first 9000, solver 22000
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CARWVDV2366STIEYS5GLYKUYLYNSSONZDWZAWIYB7D3TZG74HNLW5Y6J), [token](https://stellar.expert/explorer/testnet/contract/CCDLWKVDWOZFILNVF5UFB6J2XKBOR3SBGYBXCEJQ56MJJQJH2EGJBETK)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| joinery deposits 10000 | [f3a7046d4fab…](https://stellar.expert/explorer/testnet/tx/f3a7046d4fab8c9cf70fa8bcbf00d43f531799be8114733b75d176f396163a6d) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 0 | 0 |
| wholesaler deposits 1000 | [c1342514e79f…](https://stellar.expert/explorer/testnet/tx/c1342514e79f4d7d1554f4b15428d403565b18ad923e9ce70f467ceeeb43fdc0) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 9000 to wholesaler | [c8ff3001f734…](https://stellar.expert/explorer/testnet/tx/c8ff3001f7348ead48190e4974adb911ec9fe1c9ca98c64215c53c2ba9f8a0a9) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 6000 to trader | [19507e2d9e92…](https://stellar.expert/explorer/testnet/tx/19507e2d9e9231f0a7b53227f17dfce97e6ec58811eaf8225c4d48fb7804a3b5) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| trader records a debt of 6000 to haulier | [2ab9d1891bf7…](https://stellar.expert/explorer/testnet/tx/2ab9d1891bf7b0639a22c67a7589ecccca136e779185befb0992a17666b4ba34) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| haulier records a debt of 6000 to workshop | [c0347dc0435f…](https://stellar.expert/explorer/testnet/tx/c0347dc0435fd3ce9f356a10b92e4ad0396c5cb9b80ac44c3b3a2a56c5435d30) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| workshop records a debt of 4000 to joinery | [070de2cb7ed5…](https://stellar.expert/explorer/testnet/tx/070de2cb7ed5f662bf8a5c480f24e3a3a3709d8ba659b29dbd50a379692ff641) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| wholesaler records a debt of 15000 to haulier | [8cbcb6b414f1…](https://stellar.expert/explorer/testnet/tx/8cbcb6b414f159bffdd84283786a04f09dd06fabe7c8c1d4caeac7df6138f5d2) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Manager closes the round | [ad9ef178765c…](https://stellar.expert/explorer/testnet/tx/ad9ef178765c7dfaca458d473503f21b9e98052277c81ef4295140c615fa5bb0) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Solver proposes the best settlement | [23f36a2cf700…](https://stellar.expert/explorer/testnet/tx/23f36a2cf700ad695add19d2bf513517676a2c6a3336863d3f024392e65afbbf) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Round finalized | [59dd094a3db0…](https://stellar.expert/explorer/testnet/tx/59dd094a3db0580bf7680d2d255f73c8adbaa39f11f858a33e10118ef8eff48a) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000 | 0 |

## B4 — Funded advances unlock the rest

Two advances from a financier settle the invoices the solver had to leave.

- Expected: 46000 settled
- Obtained: balances: joinery 0, trader 0, haulier 15000, workshop 2000, wholesaler 0, financier 0; all or nothing 0, largest first 9000, solver 22000; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAASOGE2ILK7M7Z6PRM7U5X22QBK5DEDZZ346HJ3AZLC2X6MU5AF7MGM), [token](https://stellar.expert/explorer/testnet/contract/CAFGA7TVHEW5GJTH3OCJDMDBXRZ2A643J2LRFYAUJMZXXKJEVYPRGXSP)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| joinery deposits 10000 | [8ec6a230dda1…](https://stellar.expert/explorer/testnet/tx/8ec6a230dda10ba430918ea635e05dd193d7615b43cf25edbfc373d40c430320) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 0, financier 0 | 0 |
| wholesaler deposits 1000 | [580b0e7d5186…](https://stellar.expert/explorer/testnet/tx/580b0e7d5186231cd0db33cf0d62064ea514ad9f40928b45afa991c39e9bc464) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| joinery records a debt of 9000 to wholesaler | [2c2a2e626b45…](https://stellar.expert/explorer/testnet/tx/2c2a2e626b45230f5d42792c1631d8c666e3481e27dee740d4b6de9cb94720b9) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| joinery records a debt of 6000 to trader | [57deb9f790b4…](https://stellar.expert/explorer/testnet/tx/57deb9f790b47046730f44178011eeb5c768fcef98b7ac20fdae12d1fc6d4172) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| trader records a debt of 6000 to haulier | [a75a96fd703a…](https://stellar.expert/explorer/testnet/tx/a75a96fd703af9558ffcfc81a8ea0715c2855004aa65d43cff5eadfd92dc9af8) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| haulier records a debt of 6000 to workshop | [f15e232afa54…](https://stellar.expert/explorer/testnet/tx/f15e232afa54a65bd047d2ee0f9a524c2e68b7389cda1b14a456d4bc840e3f3f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| workshop records a debt of 4000 to joinery | [2c94fae00c95…](https://stellar.expert/explorer/testnet/tx/2c94fae00c9562de5f66663ba2fd0f69d37ee49efd928adce88d6acd005ef6e3) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| wholesaler records a debt of 15000 to haulier | [d6adc60ae06d…](https://stellar.expert/explorer/testnet/tx/d6adc60ae06d230f8941e4f3b5c7b1758c4aab9ec7f3c3d3a77fbc6534f771da) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| Manager closes the round | [e42a9487c78d…](https://stellar.expert/explorer/testnet/tx/e42a9487c78de2dee2c4356808241463f845fa0f0008236d800116ccb7aea261) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| Solver proposes the best settlement | [3429dd18a820…](https://stellar.expert/explorer/testnet/tx/3429dd18a8206ff2717e7f30df5f12d5384c6acaf9be200712144b27ebaf9ef1) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| Round finalized | [b753e0a6293b…](https://stellar.expert/explorer/testnet/tx/b753e0a6293b3f93880cef810ba60c84f63054b04c67ce4fd6cab3e192b89420) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 0 |
| Financier offers 1000 to joinery | [ea3172639b92…](https://stellar.expert/explorer/testnet/tx/ea3172639b92137c2bbdddfe7ef4c4e177b9e0fc3bbb3b17e3f5bd5bb8622ba7) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 1000 |
| joinery accepts the advance | [9d85eaabf975…](https://stellar.expert/explorer/testnet/tx/9d85eaabf9750a84f25d04c7f01c69571546cae5d8ddcd47ed21c5caa4e09980) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 1000 |
| Financier offers 5000 to wholesaler | [e1c385c14ad3…](https://stellar.expert/explorer/testnet/tx/e1c385c14ad3643889f11e7c4415bce8ea14835676457c315ed4daa7657d4518) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 6000 |
| wholesaler accepts the advance | [2ce020de69a7…](https://stellar.expert/explorer/testnet/tx/2ce020de69a75841ed24580fbc1aa11e388cd12cb1d92c7b3d7cac8eed338074) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 6000 |
| Round closed with the advances: everyone is solvent | [99ed0b709fab…](https://stellar.expert/explorer/testnet/tx/99ed0b709fab39aea485836c7aadf408da1d4b31c38af818342dd877ecf36a0c) | joinery 0, trader 0, haulier 15000, workshop 2000, wholesaler 0, financier 0 | 0 |

## B5 — Sale of an invoice

The supplier sells a 2000 invoice, due in 30 days, for 1900: he is paid before it is due.

- Expected: supplier paid before the due date
- Obtained: balances: haulier 0, workshop 1900, financier 2000; the invoice is due in 30 days; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCP3YESDKOY4QOEUEXAFNEEQ4KCCMSSIESH2MNPH5GDEOIK6IM6D5LSE), [token](https://stellar.expert/explorer/testnet/contract/CA27YUZBESFO6LJYLVALYDAYOY3NF5PDPKF6Y2AC2PEKIYW25QMJT2FC), [commerce](https://stellar.expert/explorer/testnet/contract/CDFJHZ4XJOBH7NGWGFDWHCPD7JIZMD64SH43H7B3LECY76ZQWHTJFL3S)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Workshop offers a job of 2000, payable 30 days after approval | [e0304e77059a…](https://stellar.expert/explorer/testnet/tx/e0304e77059a3ac1dc18b405ecb3fbd1bc6e96e7d3cd07dc69c55321b01183b3) | haulier 0, workshop 0, financier 0 | 0 |
| Haulier signs on credit, nothing locked | [d3f55aeddfb8…](https://stellar.expert/explorer/testnet/tx/d3f55aeddfb88c0518c67e352dd22329f93767f674ea457f34fe9c4cb2330ad1) | haulier 0, workshop 0, financier 0 | 0 |
| Workshop declares the work done | [f78104fa3efe…](https://stellar.expert/explorer/testnet/tx/f78104fa3efe7ded4628b5a35422666d9023d7a1a6e5058ef445e53cfa19b663) | haulier 0, workshop 0, financier 0 | 0 |
| Haulier accepts: the invoice of 2000 is recorded | [40bef46a73b8…](https://stellar.expert/explorer/testnet/tx/40bef46a73b85ecaad1b40d1ce75d9809cd6a462ec55d412a3d8ca0733e7fb36) | haulier 0, workshop 0, financier 0 | 0 |
| Workshop puts the invoice up for sale at 1900 | [c5dfcc7da53c…](https://stellar.expert/explorer/testnet/tx/c5dfcc7da53c32be368c435c6ee63c63c8de3bddebd1c06eb8fbd314afe91788) | haulier 0, workshop 0, financier 0 | 0 |
| Financier buys it | [0fdd6723ca35…](https://stellar.expert/explorer/testnet/tx/0fdd6723ca35b521e41c4481bb7dfbfb5b188031a2061923eb85fce8fe0c0b56) | haulier 0, workshop 1900, financier 0 | 0 |
| haulier deposits 2000 | [9d7780e9dfa2…](https://stellar.expert/explorer/testnet/tx/9d7780e9dfa236cdca5b974ec156a5dfb146a86aaa0bf8e9f9935a3b70035085) | haulier 2000, workshop 1900, financier 0 | 0 |
| Round closed: the financier is paid | [311dedb8dfa3…](https://stellar.expert/explorer/testnet/tx/311dedb8dfa3002996e47480842f510a78c189504750f03b0a45d4535054b8ba) | haulier 0, workshop 1900, financier 2000 | 0 |

## B6 — Unpaid invoice and guarantee fund

The fund pays the creditor and suspends the debtor until he reimburses.

- Expected: creditor paid, debtor suspended
- Obtained: balances: trader 0, haulier 0, workshop 1000; 1200 in the guarantee fund
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD4DPQPYNUMAXACG3E4VGFPAVJKYRHZOJDIDBCYUOUD754WQCNN5JMPV), [token](https://stellar.expert/explorer/testnet/contract/CDGMTPLA6HZOJS42UUIQMK2M4KWOWMRYNVEJX4JDABFUZZVIULOBTFK6)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| workshop contributes 600 to the fund | [ed5c2853d15b…](https://stellar.expert/explorer/testnet/tx/ed5c2853d15b984b243b5d653f817dc6409fb1daa4e1c7772578034bcaca3252) | trader 0, haulier 0, workshop 0 | 0 |
| haulier contributes 600 to the fund | [2421ca5d465a…](https://stellar.expert/explorer/testnet/tx/2421ca5d465ad8e0563cd63e11309e3b75c107ebc97ca538b420d9a2401ff026) | trader 0, haulier 0, workshop 0 | 0 |
| trader records a debt of 1000 to workshop | [fb3b5a0a7a38…](https://stellar.expert/explorer/testnet/tx/fb3b5a0a7a389d6f47d4e0712d3d374a6dc37d7a512390645a30126278f53b33) | trader 0, haulier 0, workshop 0 | 0 |
| Workshop claims the unpaid invoice | [07e48386a18a…](https://stellar.expert/explorer/testnet/tx/07e48386a18aacef0af9af8c65d0ee5c0272da6e5a8b4b515c03d2b793fe9e69) | trader 0, haulier 0, workshop 0 | 0 |
| Manager approves: the fund pays | [67b02941717b…](https://stellar.expert/explorer/testnet/tx/67b02941717bf4b96bb2dc92a095d5d4e5509448fdab76998ebafef0baff8d1d) | trader 0, haulier 0, workshop 1000 | 0 |
| Trader reimburses the fund | [0976930c6c32…](https://stellar.expert/explorer/testnet/tx/0976930c6c32cb9511b2d99b6337a47f768ef1f95b79a993427549e6fea0851c) | trader 0, haulier 0, workshop 1000 | 0 |

## B7 — Impossible settlement proposed by a solver

A has 100 and owes 100 and 300: a proposal paying both is refused by the contract.

- Expected: refused by the contract; only what is payable is settled
- Obtained: balances: a 0, b 100, c 0; 1 invoice(s) still open; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD5QKHD3AH3EK3IAM4OIDIRS57TSTSU4LD5S6V55UWPI3PE47KQE6P5B), [token](https://stellar.expert/explorer/testnet/contract/CDODN7T4DERHEW2YU6XW65WTSQ3O5Q3W43MI34KWCOFRI5UWEBN3U5JW)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 100 | [c76a78f7c228…](https://stellar.expert/explorer/testnet/tx/c76a78f7c2289c4532fd8acd270cf63b84ab4a455e576127f63e1cbd76408d08) | a 100, b 0, c 0 | 0 |
| a records a debt of 100 to b | [46edf4ee3891…](https://stellar.expert/explorer/testnet/tx/46edf4ee3891e0b652d43404bc4ac03acd081841e3ac608631c401657d625435) | a 100, b 0, c 0 | 0 |
| a records a debt of 300 to c | [78e866224793…](https://stellar.expert/explorer/testnet/tx/78e8662247939fdd465743a0d3e620ba374cd74d2b66c801054117c2b08323ca) | a 100, b 0, c 0 | 0 |
| Manager closes the round | [a7d93c6915c9…](https://stellar.expert/explorer/testnet/tx/a7d93c6915c929854a3be19decc7f72caf4a0da07df36c85fc6fb085979c71ad) | a 100, b 0, c 0 | 0 |
| Refused: Solver proposes to pay both debts — This settlement would leave a participant unable to pay. | none | a 100, b 0, c 0 | 0 |
| Solver proposes what can be paid | [96e72b3e9f5d…](https://stellar.expert/explorer/testnet/tx/96e72b3e9f5d59c9940d622ec455cdcc17105d2de0af2340d14fb859ccdcc67c) | a 100, b 0, c 0 | 0 |
| Round finalized | [f6e5aced8222…](https://stellar.expert/explorer/testnet/tx/f6e5aced82221fde2784ec73f4e3907d61ad750a627d3d3ce3ffa2e17a733ead) | a 0, b 100, c 0 | 0 |

## B8 — Two competing solvers

The better score replaces the other; coming back with the worse one is refused.

- Expected: the best score wins
- Obtained: balances: joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000; 2 invoice(s) still open; second solver recorded as winner; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CC3VA5QLPPLDQTQAQ5RHR2YXRAOSNLPZ6SLCHZZRJG6ZWHDE3QNA4PPX), [token](https://stellar.expert/explorer/testnet/contract/CCWDK7BPY3GTQQIZIJWMOHYZHQD7TT2REXG3CIWOZEPUGEDHAC5IUZ3E)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| joinery deposits 10000 | [d55741204ca5…](https://stellar.expert/explorer/testnet/tx/d55741204ca52a6da2401e4483f683cc674f47d366236033e12604d1657ee62f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 0 | 0 |
| wholesaler deposits 1000 | [1ac6b9da9ba3…](https://stellar.expert/explorer/testnet/tx/1ac6b9da9ba3066198e43ffe9a2ee45b37d627b6ef18b94b4796df4a846f7147) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 9000 to wholesaler | [51352875a025…](https://stellar.expert/explorer/testnet/tx/51352875a025d33d9d30b90c319988bc3e29810367a4fb21323877db3d65211c) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 6000 to trader | [3cb3fa7ba4d2…](https://stellar.expert/explorer/testnet/tx/3cb3fa7ba4d242337cdfdd2170eda333220aedcf23485d9486b5dacc4caf3315) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| trader records a debt of 6000 to haulier | [a43321497b19…](https://stellar.expert/explorer/testnet/tx/a43321497b192e5335767a5bb9573be862a254e96cb7afe172bb48488afe5a9e) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| haulier records a debt of 6000 to workshop | [da13965f042d…](https://stellar.expert/explorer/testnet/tx/da13965f042d2f4987a253fdd546e7f4932c5c7df01ee90264229c5195b8af9e) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| workshop records a debt of 4000 to joinery | [17d3845c90f9…](https://stellar.expert/explorer/testnet/tx/17d3845c90f9d0cf8c960b347ed8829379c042140e5465b31e3c1c317e5d7bb4) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| wholesaler records a debt of 15000 to haulier | [4c8a2ccd560a…](https://stellar.expert/explorer/testnet/tx/4c8a2ccd560ae8ee148ac839d146307fce1f2db14fba07410a173b3adb5b80d6) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Manager closes the round | [c3d6359c0f8a…](https://stellar.expert/explorer/testnet/tx/c3d6359c0f8a4fcdb9b6d0c3b0f9768690a01e36f00120ae328ee0be10ceec4a) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| First solver proposes largest first (9000) | [97e981c72edd…](https://stellar.expert/explorer/testnet/tx/97e981c72eddbe0aa9822494dddecc0ed694ebd361ef7d6cc923dc11571515e7) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Second solver proposes the best (22000) | [5b8a041f44fd…](https://stellar.expert/explorer/testnet/tx/5b8a041f44fde49483f5a79af1649bb17ffd94d80956b04fdbe790bde48ccc86) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Refused: First solver comes back with the worse proposal — Another proposal already settles at least as much. | none | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Round finalized | [a7a2d9554df6…](https://stellar.expert/explorer/testnet/tx/a7a2d9554df63d658995c9879b6731c483a38bed83fd7c2d6609dee8f2c16ea0) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000 | 0 |

## B9 — No solver answers

Nothing is proposed during the window: nothing moves and the debts remain.

- Expected: nothing settled, debts remain
- Obtained: balances: a 100, b 0; 1 invoice(s) still open
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBGOWVX7WSXMXXYECNWIZODO3KELCNBBLR2HCKU7ALD2U5PTBSVJGTN2), [token](https://stellar.expert/explorer/testnet/contract/CBGAFEZHBOM7TDTUTHDEYIMG6FGUWNENW7ALMIO6QMHI6UWQN325J6TE)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 100 | [1515ecc50916…](https://stellar.expert/explorer/testnet/tx/1515ecc50916621f57e599520d07c3c33728f88744d6fb82633119183241026f) | a 100, b 0 | 0 |
| a records a debt of 300 to b | [c763c4727ffe…](https://stellar.expert/explorer/testnet/tx/c763c4727ffe2d49e3a3e7ba6ef3aab07919e0336e69d4ae404dee0958ef5a22) | a 100, b 0 | 0 |
| Manager closes the round | [f1aa4c2b5578…](https://stellar.expert/explorer/testnet/tx/f1aa4c2b5578075550a43b1428bc4f5e7ee746b2531904e32c95f0aaa17f2372) | a 100, b 0 | 0 |
| Nobody proposed: a third party closes the round | [4d61f3f8e948…](https://stellar.expert/explorer/testnet/tx/4d61f3f8e94897a81a2273a28a2730e48c477f25874f15327b9a71b7b4ffba10) | a 100, b 0 | 0 |

## B10 — Withdrawal during a settlement

A debtor of the open round cannot take his money out before it ends.

- Expected: refused to the debtor
- Obtained: balances: a 100, b 0; 1 invoice(s) still open; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAEVBOAKFRUAWLBNGGUZNOHEVJNOMCSFJFYNDCZ26SXY6N3Y5Y53OABH), [token](https://stellar.expert/explorer/testnet/contract/CANLW3UVA6YH5YNEJHQWL62Y3BKRLNWDHCMKUZYMT4MF2H7ZSAC5WGXK)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 100 | [7a3311437142…](https://stellar.expert/explorer/testnet/tx/7a3311437142536dd059756b67e6320b510a6accc1d87c59f52c0a93c6738229) | a 100, b 0 | 0 |
| a records a debt of 300 to b | [6273bcb3028f…](https://stellar.expert/explorer/testnet/tx/6273bcb3028f22ea2236a5b93f9430eb51969d934710bccc77bd553e114c0bf5) | a 100, b 0 | 0 |
| Manager closes the round | [84353c56d9de…](https://stellar.expert/explorer/testnet/tx/84353c56d9de427f639a6c7418bd6015033059b8e74186cf276b7ca1bcf4dc6f) | a 100, b 0 | 0 |
| Refused: A tries to withdraw during the round — These funds or debts are held by a clearing round in progress. | none | a 100, b 0 | 0 |
| Round finalized | [2dfc7cca50b4…](https://stellar.expert/explorer/testnet/tx/2dfc7cca50b4192c14b41ba83171c5832f8b74bade41f63bc97a5f22ac358b61) | a 100, b 0 | 0 |

## B11 — Fake invoice made up by the creditor

Only the debtor can record a debt.

- Expected: impossible: only the debtor records it
- Obtained: balances: a 0, b 0; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD4XBBHNJHMGSXSFFZ2PVTKHS5A3E4J547CHSINHOOPYAKYT2ZYDFK36), [token](https://stellar.expert/explorer/testnet/contract/CCRG6HV3U4AMDRQ7ES5W5GA3WIXUUZYNJ6DFNLGBBYUFOLUMWSYJF5Z7)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Refused: B records a debt of A, without A's signature — A required party did not sign, so the contract moves nobody's money. | [31a3e5b0d647…](https://stellar.expert/explorer/testnet/tx/31a3e5b0d6471aeab3637ed82056e70a169515c866f18a6d3256d844a4cad9f4) | a 0, b 0 | 0 |

## B12 — Excluded member with debts

An excluded member takes no new commitment but still settles what he owes.

- Expected: he settles his affairs, with no new commitments
- Obtained: balances: a 0, b 500; all debts settled; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAKI35GV6KRZ4FCTLKECMUMD5EMJFRATQKZVSNURUIGDPZ2TYDF7KTT4), [token](https://stellar.expert/explorer/testnet/contract/CB2CX5X2WMQVDXRXK2IFWLZ4DO6AA3EI3EU4UCNRDJUPQRYPUY43STFP)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a records a debt of 500 to b | [1d41fb06c7ce…](https://stellar.expert/explorer/testnet/tx/1d41fb06c7ce2c720620a92479e228191db2de4479c40e1c7bf6303532417a7e) | a 0, b 0 | 0 |
| Manager excludes A | [259bcea18d53…](https://stellar.expert/explorer/testnet/tx/259bcea18d53f30ba02ac47439a110b4b8f1bf47861f3dd5bc6705482ab4e4b7) | a 0, b 0 | 0 |
| Refused: A tries a new commitment — This account is not a member of the circle. | none | a 0, b 0 | 0 |
| a deposits 500 | [48d4a28fed6d…](https://stellar.expert/explorer/testnet/tx/48d4a28fed6dd41eca12584a154d49e4437e64312f3c76bd1dfcf7a522bc88f6) | a 500, b 0 | 0 |
| Round closed: A's debt is paid | [9f6c0fe59040…](https://stellar.expert/explorer/testnet/tx/9f6c0fe5904020ec74b58fec4ce4e9b3dc403a443a6a66c70a340c91be75fd0f) | a 0, b 500 | 0 |

## L1 — From the building site to the supply chain

The validated work becomes a debt that nets with the artisan's own invoices: only the owner brings money. On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.

- Expected: 3,000 of invoices settled with 1,000: haulier paid, artisan and sawmill cleared
- Obtained: balances: owner 0, artisan 0, sawmill 0, haulier 1000; 3000 of invoices settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBP5X5YMHYUF3JK4PE7SO3YV3ZLXHKJBVDJZSWPBZEWPVR2XACNJUQDD), [token](https://stellar.expert/explorer/testnet/contract/CDNK5M433OKJ6LUJKAXV7UJAH5TQUJESWRWPTZQ67CKEIGWEXWI7LTGB), [commerce](https://stellar.expert/explorer/testnet/contract/CDZGHOBTYTORAHJMSMRSXALQCBL5REMV7C3Q72HFKRZMZ3RXTIIZHIYM)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Work order on credit: artisan proposes 1000, bond 0 | [45372ee21a51…](https://stellar.expert/explorer/testnet/tx/45372ee21a518aeeddf0800aed75b174f68ee72fa22f841a604f03abbaeeedf8) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: owner signs on credit, nothing locked | [2f58a424b0f7…](https://stellar.expert/explorer/testnet/tx/2f58a424b0f766905a995f8b35b5a9785cb1d695c72662256b347a43dd9c2980) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: artisan declares the work done | [71feceb0154c…](https://stellar.expert/explorer/testnet/tx/71feceb0154cbba8d904bfb855be9a87dfac9dc2b3caed9ba01cd51b38e153a2) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Foreman validates | [4e9d3561000b…](https://stellar.expert/explorer/testnet/tx/4e9d3561000b189c6bc166268c489a1fd7cb1c831cbbcc6a4b7ab04437bce2cb) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| artisan records a debt of 1000 to sawmill | [a236615fc96a…](https://stellar.expert/explorer/testnet/tx/a236615fc96a57494c2312ffd4494570d34201c11cc9b39de510ed75e1669f2d) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| sawmill records a debt of 1000 to haulier | [054cb6dcae79…](https://stellar.expert/explorer/testnet/tx/054cb6dcae79a937ebb7670d537cec8c7c41106870a7a293f77e061dc79d1606) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Owner deposits 1000 | [b95a031c49c3…](https://stellar.expert/explorer/testnet/tx/b95a031c49c3c7bac09d9068eb88b34356500dfaf345a083b7c34a321ee7369d) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Netting round: everyone is solvent | [ce647c51521e…](https://stellar.expert/explorer/testnet/tx/ce647c51521ebfa7b125cebb1db4326cc49449b99d2b9c9d8ff33849762fb596) | owner 0, artisan 0, sawmill 0, haulier 1000 | 0 |

## L2 — The loop closes

The haulier also owes the owner 1000 on another job: the loop needs no money at all. On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.

- Expected: 4,000 settled with 0
- Obtained: balances: owner 0, artisan 0, sawmill 0, haulier 0; 4000 of invoices settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD6AG6I2LDZLJLPGIO5PYVIQNJXJK3PYY5L6HZ42Q2W72KKRYV3ZLUYK), [token](https://stellar.expert/explorer/testnet/contract/CAH7YKUGVMSATW7SFGZWXZNHDRQTFTDNB3QFCR5MV7UPO7VXJF7QCFES), [commerce](https://stellar.expert/explorer/testnet/contract/CCKXUJC27BAPQURZIM72DDAFUDK5OSFCUVDNOGSE6KIGPDNUCATYNMBE)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Work order on credit: artisan proposes 1000, bond 0 | [f94c10fae1d5…](https://stellar.expert/explorer/testnet/tx/f94c10fae1d52bf4c9bf5741aad60df9aad184784e1d8c8def27c554e1754e16) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: owner signs on credit, nothing locked | [36c1a7cd7523…](https://stellar.expert/explorer/testnet/tx/36c1a7cd75230b929e5f02fb7cb347d30c46e6614b23a5f9f962a41a8cf7cdf3) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: artisan declares the work done | [0d240fae8429…](https://stellar.expert/explorer/testnet/tx/0d240fae8429428fd73198ce23786448cf390e285a84ef7671052c2ab295e466) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Foreman validates | [13c199c21888…](https://stellar.expert/explorer/testnet/tx/13c199c218883d6c7c46ebcfeb61a6a7114757024a3539dba83a302147866375) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| artisan records a debt of 1000 to sawmill | [2ff89e5747c5…](https://stellar.expert/explorer/testnet/tx/2ff89e5747c50e1ce0507ba1f2dd78b6d66cc773be49627cd58340dcd611b0c0) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| sawmill records a debt of 1000 to haulier | [e0435375b47b…](https://stellar.expert/explorer/testnet/tx/e0435375b47b99e2ce1abe9e10174494f4ae5ecd5390968f76e023651cd6c1bb) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| haulier records a debt of 1000 to owner | [4ff610f55b23…](https://stellar.expert/explorer/testnet/tx/4ff610f55b2332e9ea11ca2e6995fbadae295eaa6f1ddb60999d0b4c9bae5f81) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Netting round: the loop cancels out | [18e0f89118e1…](https://stellar.expert/explorer/testnet/tx/18e0f89118e1d7df0a0a71a9fe1075734cf27e0a53fd64947a71d8414c9a9fd5) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |

## L3 — Work refused

The foreman refuses: no debt is created for the work, so the chain behind the artisan is not paid and its debts remain. On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.

- Expected: no debt for the work; the chain is not paid, the other debts remain
- Obtained: balances: owner 1000, artisan 0, sawmill 0, haulier 0; 2 invoice(s) still open; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCFPMKY4V6V3C3RPMW4G72ZGF46PQPRHIYBYROR4PIQLSWBSF5VAI4TB), [token](https://stellar.expert/explorer/testnet/contract/CCZ7RSPXNZOM4ZI2EDRFUQZZYUESMP7Y6IRREIRZULQCL27JM3JBUV62), [commerce](https://stellar.expert/explorer/testnet/contract/CCVB4R33ZDVCNYFBWTBOSOPIBI3BGKAYRBK45ECEAN3LPQXGNJIEKD3S)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Work order on credit: artisan proposes 1000, bond 0 | [b0e57b85bdba…](https://stellar.expert/explorer/testnet/tx/b0e57b85bdba74dcf90bdddd6cf3e535d4f07491e9366380b9951c6907f0f48f) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: owner signs on credit, nothing locked | [cfc70b7fc5dd…](https://stellar.expert/explorer/testnet/tx/cfc70b7fc5ddca93907bf11ba329c2af307d5014792d2d50523eb8a3f1b52d45) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: artisan declares the work done | [052882fcda69…](https://stellar.expert/explorer/testnet/tx/052882fcda69a79514aa380df70cd9a377632daa7de1b73319230e49dc1f56ec) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Foreman refuses the work | [89082f30e976…](https://stellar.expert/explorer/testnet/tx/89082f30e976ec0e1176f0afa28ed1e10b1d6635aeed35abd0412bc7bc8fa641) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| artisan records a debt of 1000 to sawmill | [a0c40a66278a…](https://stellar.expert/explorer/testnet/tx/a0c40a66278acab374bf507269bf1f6787255e7062b6211493b00e26fc116b48) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| sawmill records a debt of 1000 to haulier | [c2d2177266ec…](https://stellar.expert/explorer/testnet/tx/c2d2177266ec5d7ec87257db15e0e023a284608d4b152b6f02f8b3e3ee12ecea) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Owner deposits 1000 | [c67910d8594f…](https://stellar.expert/explorer/testnet/tx/c67910d8594fc4ba4d19f4db0f91373eec652677c555f8cf172da3db6a7b435a) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Netting round opened: nobody in the chain can pay | [244370f61fcb…](https://stellar.expert/explorer/testnet/tx/244370f61fcbf764471b33de86c54ba4f7364d9cf0c796779255d6eca8ad98fb) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Refused: A solver tries to settle the chain anyway — This settlement would leave a participant unable to pay. | none | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Round finalized: nothing settled | [059a926136a1…](https://stellar.expert/explorer/testnet/tx/059a926136a19e5558c0b3c63500acdea65b5f8ff982527aa192c2ea0914fc73) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |

