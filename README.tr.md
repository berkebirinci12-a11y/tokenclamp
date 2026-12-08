<p align="center">
  <img src="assets/banner.svg" alt="tokenclamp: tokenleri kıs, düşünmeyi değil" width="100%">
</p>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

**tokenclamp, Claude Code'u ilk mesajdan son mesaja kadar tutumlu tutar.** Bir kez kur, unut.

- **Daha az istek.** Her istek bütün konuşmayı yeniden gönderir. Ajan önceden planlar, gerekeni tek seferde alır, düzenleme ve testi tek adımda yapar.
- **Çok kısa cevaplar.** Üç seviye var. Varsayılan `ultra`.
- **Kısa loglar.** Derleme, test ve kurulum çıktısı hatalara ve özete iner. Tam çıktı dosyaya kaydedilir.
- **Tam kalite.** Asla kısılmayacaklar bellidir: kodu okumak, kök nedeni bulmak, sonucu test etmek, hataların tam metni, güvenlik uyarıları.

| Ölçülen | Sonuç |
| --- | ---: |
| Derleme, test ve kurulum logları | **%88 ila %98 daha küçük**, gereken her bilgi korunuyor |
| Son cevaplar | **%34 daha kısa** |
| Küçük görevlerin toplam maliyeti | **%3 daha düşük** |
| Çözülen görev | **9/9** |

<sub>Cevap, maliyet ve görevler: kurallarla 9, kuralsız 9 ajan koşusu. İki grupta da başka bir kısalık aracı zaten açıktı. Örneklem küçüktür. Loglar: 6 örnek log. [Ajan testi](bench/live/README.md) · [Log ölçümü](BENCHMARK.md)</sub>

## Kurulum

Birini seç. [Node.js](https://nodejs.org) 20 veya üstü gerekir.

### Claude Code (önerilen)

Bu iki satırı Claude Code içine yaz, sonra yeni bir oturum aç. Bundan sonra her oturumda etkindir.

```text
/plugin marketplace add berkebirinci12-a11y/tokenclamp
/plugin install tokenclamp@tokenclamp
```

### Herhangi bir ajan, tek komut

Skill'i hook'lar olmadan Claude Code'a ve `~/.agents/skills` okuyan ajanlara kurar. [Git](https://git-scm.com) gerekir. Güncellemek için tekrar çalıştır.

```bash
npx github:berkebirinci12-a11y/tokenclamp
```

Sonra `/tokenclamp` yaz veya ajanından token tasarrufu iste. Hook'lar olmadığı için bunu her oturumda bir kez yaparsın. Ya bunu ya eklentiyi kullan, ikisini birden değil.

### Claude uygulaması, terminalsiz

[`tokenclamp-skill.zip`](https://github.com/berkebirinci12-a11y/tokenclamp/releases/latest/download/tokenclamp-skill.zip) dosyasını indir ve Claude ayarlarındaki Skills sayfasından yükle.

## Kullanım

Bunları normal mesaj gibi yaz. Cevabı hook verir, bu yüzden **token harcamazlar**.

| Yaz | Etkisi |
| --- | --- |
| `tokenclamp ultra` | Yalnızca sonuç, kısa parçalar halinde. Varsayılan |
| `tokenclamp full` | Kısa cümleler, önce cevap |
| `tokenclamp lite` | Tam cümleler, dolgu yok |
| `tokenclamp off` / `tokenclamp on` | Her şeyi durdurur ya da son seviyeye döner |
| `tokenclamp status` | Seviye ve bu oturumun istek sayısı, çıktı tokenleri, bağlam boyutu |

Seviyen yeni oturumlarda da korunur. Sabitlemek için `TOKENCLAMP` ortam değişkenini `lite`, `full`, `ultra` ya da `off` yap.

Ek komutlar: `/tokenclamp:commit` (commit mesajı), `/tokenclamp:review` (satır satır inceleme), `/tokenclamp:compress CLAUDE.md` (talimat dosyasını kısaltır, aslını saklar).

Başka bir kısalık eklentisiyle birlikte çalıştırma: iki kural setinin bedelini ödersin.

## Log sonuçları

| Senaryo | Atılan çıktı | Korunan önemli bilgi | `tail -50` ile korunan |
| --- | ---: | ---: | ---: |
| pytest, 900 testten 3'ü hatalı | %95 | 10/10 | 9/10 |
| jest, başta hata, sonra 400 başarılı dosya | %96 | 4/4 | 1/4 |
| cargo build, 320 paket içinde 2 hata | %88 | 6/6 | 4/6 |
| docker build, hatalı adım | %98 | 2/2 | 1/2 |
| npm install, sorunsuz | %96 | 3/3 | 2/3 |
| node --test, 400 testten 1'i hatalı | %92 | 3/3 | 3/3 |

**Bu oranlar yalnızca komut çıktısı içindir, toplam kullanımın için değil.** Çıktıların çoğu ilgili aracın biçiminde üretilmiştir. Yöntem ve sınırlar: [BENCHMARK.md](BENCHMARK.md).

## Bilmen gereken sınır

Claude Code, *başarısız* olmuş bir komutun çıktısını hook ile kısaltmaya izin vermez. Bypass izin modunda tokenclamp, komutu baştan kıskaç üzerinden çalıştırarak bunu çözer. Diğer modlarda komutlarını değiştirmez, çünkü izin kuralların eşleşmez olurdu.

## Kaldırma

| Kurulum | Kaldırma |
| --- | --- |
| `/plugin` | `/plugin uninstall tokenclamp@tokenclamp` |
| `npx` | `npx github:berkebirinci12-a11y/tokenclamp --uninstall` |

## Her eklentiden çok kazandıran şey

Önce kurulumunu sadeleştir. Sistem istemi, skill listeleri ve araç listeleri her istekle yeniden gönderilir. Kullanmadığın eklentileri ve MCP sunucularını kaldır. Ne kadar yer tuttuklarını `/context` gösterir.

## Güvenlik ve gizlilik

Ağ kodu, telemetri ve bağımlılık yoktur. Kurulum betiği yalnızca kendi klasörünü değiştirir. Her değişiklik CodeQL ve üç işletim sisteminde testten geçer. Ayrıntılar: [SECURITY.md](SECURITY.md). Tam çıktılar, sistemin geçici dizininde sana özel bir klasöre yazılır. 24 saatten eski klasörler, bir sonraki kayıtta silinir.

## Katkı ve lisans

En faydalı katkı, kötü kısaltılan çıktı örnekleridir: [CONTRIBUTING.md](CONTRIBUTING.md). Lisans: [MIT](LICENSE).
