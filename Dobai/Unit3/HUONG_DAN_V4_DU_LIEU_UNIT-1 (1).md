# HƯỚNG DẪN V4 — LÀM TRỌN DỮ LIỆU MỘT UNIT CHO WEB DOBAI
## (Dịch từng từ/câu/đoạn + Lời giải chữ + Lời giải trực quan cho MỌI câu)

Dành cho **mọi AI** (Claude, ChatGPT, Gemini…). Người dùng gửi một Unit (đề cương PDF/DOCX hoặc chữ đề) kèm file này; AI làm đúng các bước dưới đây và trả về **JSON đúng khuôn mà web đọc được**. Khuôn dưới đây được lấy **trực tiếp từ mã của web** (khối `unit-import`, `vz-gen`), không phải đoán.

> Hướng dẫn V3 (docx lời giải), hướng dẫn dịch cũ (file `.md`+`.js` kiểu `d-tu2`) và các file bàn giao cũ **không dùng nữa** cho việc này. Lý do: web hiện có đường nạp bằng JSON (mục 1) nhanh và kiểm tra lỗi tự động.

---

## 0. Đọc trước

1. Làm **theo thứ tự** G0 → G6 (mục 3). Không làm lời giải trực quan trước khi xong dịch (trực quan cần chữ của câu).
2. **Mọi câu phải có đủ**: đáp án, dịch, nghĩa 4 đáp án, nghĩa từng từ, lời giải chữ, và lời giải trực quan. **Không được bỏ câu, không rút gọn bằng "…"**. (Unit 2 chỉ mới có vài câu trực quan; Unit mới phải có **100 %**.)
3. Đáp án phải **tự giải 2 lần độc lập**. Có đáp án chính thức thì dùng đúng đáp án đó. Câu mơ hồ ghi rõ trong `ex.t` (mục 4.6).
4. Chép **nguyên văn** đề, không sửa lỗi của đề (lỗi đề ghi vào `ex.t`). Chữ **in đậm** của A/B/C/D trong file Word **không phải đáp án**.
5. Chỉ trả JSON thuần (không giải thích ngoài JSON) khi nộp dữ liệu; mỗi lượt gửi một đoạn JSON **trong một khối mã duy nhất**.
7. **Trước khi viết bất cứ câu nào, đọc mục 7B (chuẩn chất lượng) và 7C (11 cặp mẫu vàng) rồi viết đúng độ chi tiết đó.** Rút ngắn, chung chung, thiếu từ, thiếu bước = **làm lại**. Muốn khỏi bị cắt thì **giảm số câu mỗi lượt**, không giảm chất lượng từng câu.
6. **Bắt buộc có bản đọc duyệt `.docx`** (mục 8B): lời giải chữ **và** lời giải trực quan, sinh từ đúng JSON sẽ nạp. **Người dùng đọc docx và nói "ổn" thì mới nạp JSON vào web.** Chưa được duyệt thì AI không bảo người dùng nạp.

---

## 1. Web cần những gói dữ liệu nào, nạp ở đâu

| Gói | Nội dung | Định dạng | Nạp vào web |
|---|---|---|---|
| **A** | Đáp án + dịch câu + nghĩa 4 đáp án + nghĩa từng từ + cụm từ + **lời giải chữ** (vì sao chọn / vì sao loại / ghi nhớ) | JSON, khóa = số câu (mục 4) | Trang chủ → **Nạp đề Unit mới** → thẻ **Bổ sung** → **Dùng AI bên ngoài** → dán JSON → *Kiểm tra & xem trước* → *Lưu* |
| **B** | Đoạn văn: dịch từng câu, dịch cả đoạn, nghĩa từng từ trong đoạn | JSON (mục 5) | Web tự làm được bằng tùy chọn *Dịch cả đoạn văn* ở thẻ Bổ sung (chế độ **Làm trên web**). Nếu AI ngoài làm: gửi lại cho người phát triển nạp (web chưa có ô dán riêng cho gói B — **chưa kiểm chứng**) |
| **D** | **Bản đọc duyệt `.docx`** (A + B + C gộp, dễ đọc) | `.docx` sinh từ JSON bằng script mục 8B | Chỉ để **người dùng kiểm trước**; không nạp vào web |
| **C** | **Lời giải trực quan** (bôi sáng cụm từ + nhãn nổi + giải thích từng bước, rồi đáp án, rồi vì sao loại) | JSON, khóa = số câu (mục 6) | Mở câu trong bài → **Lời giải trực quan → Tạo bằng AI → AI bên ngoài** (khối `vz-gen`) → dán JSON |

Giới hạn web: gói A tối đa 60 câu/lần dán, gói C tối đa 45 câu/lần dán. Web **lưu phần đạt, báo lỗi phần chưa đạt**, nên AI có thể trả **từng đợt 10–15 câu** (khóa vẫn là **số câu thật** trong phần đó); phần còn thiếu web sẽ liệt kê ở lần sau. (Gói A đã kiểm chứng trong mã là chạy theo đợt; gói C làm tương tự nhưng **chưa kiểm chứng** nhiều đợt — nếu web báo lỗi, dán một lần cả phần.)

**Thứ tự phụ thuộc:** gói A trước (web cần chữ câu `q` và đáp án), rồi gói B, rồi gói C. Câu có chỗ trống nằm trong đoạn văn (Exercise 6, Practice Test 1–12, 18–22) **bắt buộc** có trường `q` ở gói A, nếu không gói C không có chỗ để bôi sáng.

---

## 2. CẤU TRÚC UNIT TRONG WEB (làm chuẩn để đếm câu)

Web tra câu **theo vị trí** (câu 1 = phần tử đầu), nên mỗi phần phải **đủ số câu, đúng thứ tự**. Số câu lệch với đề → **báo người dùng**, không tự thêm bớt.

Ví dụ **Unit 3 · Cities of the future** (đề đã có sẵn trong web, tổng 137 câu):

| Mã phần | Tên phần | Số câu | Dạng (`kd` web nhận) | Đoạn văn dùng chung (khóa = câu đầu) |
|---|---|---|---|---|
| `u3e1` | Exercise 1: WORD FORM | 10 | điền (blank) | — |
| `u3e2` | Exercise 2: PREPOSITION | 10 | điền | — |
| `u3e3` | Exercise 3: GRAMMAR | 15 | điền | — |
| `u3e4` | Exercise 4: USE OF ENGLISH | 30 | điền (câu chứa chỗ trống có sẵn) | — |
| `u3e5` | Exercise 5: REARRANGEMENT | 10 | sắp xếp (arr) | — |
| `u3e6` | Exercise 6: ADVERTISEMENT/ LEAFLET/ NOTICE | 12 | điền **trong đoạn văn** | `1` (West Haven), `7` (Floating Cities) |
| `u3e7` | Exercise 7: CLOSEST MEANING | 5 | đồng nghĩa (syn) | — |
| `u3e8` | Exercise 8: OPPOSITE MEANING | 5 | trái nghĩa (ant) | — |
| `u3pt` | PRACTICE TEST | 40 | hỗn hợp | `1`, `7`, `18`, `23`, `31` |

Practice Test chia nhóm: **1–6** quảng cáo (điền) · **7–12** tờ rơi (điền) · **13–17** sắp xếp · **18–22** điền câu/mệnh đề vào đoạn · **23–30** đọc hiểu · **31–40** đọc hiểu.

Unit khác: lấy tên phần và số câu **theo đề của Unit đó**; mã phần theo mẫu `u<N>e1…u<N>e8`, `u<N>pt`. Nếu đề có dạng lạ (viết lại câu…) → **hỏi lại** người dùng trước khi làm.

---

## 3. QUY TRÌNH BẮT BUỘC (G0 → G6)

| Bước | Việc | Ra gì |
|---|---|---|
| **G0** | Đọc đề; lập bảng phần/số câu/nhóm đoạn; đối chiếu mục 2; báo lỗi đề, câu thiếu, chữ OCR nghi sai | Bảng + danh sách nghi vấn. **Dừng hỏi** nếu lệch số câu |
| **G1** | **Tự giải toàn bộ** hai lần (lần 2 điền ngược đáp án vào câu rồi đọc lại; đọc hiểu: tìm câu bằng chứng trước, chọn đáp án sau). Có đáp án chính thức thì đối chiếu | Chuỗi đáp án từng phần (`u3e1: CADBA…`) + danh sách câu không chắc |
| **G2** | Đọc 7B + 7C, rồi viết **gói A** từng phần, từng đợt 10–12 câu (mục 4) | JSON A |
| **G3** | Viết **gói B** cho mọi đoạn văn (mục 5) — hoặc để web tự dịch | JSON B |
| **G4** | Viết **gói C** cho **mọi câu** (mục 6) | JSON C |
| **G5** | **Tự kiểm bằng script** (mục 8) rồi đọc lại theo danh mục mục 9 | Báo cáo 0 lỗi |
| **G5B** | **Tạo bản đọc duyệt `.docx`** (mục 8B) cho từng phần (hoặc cả unit), gửi người dùng | `Unit<N>_<phan>_doc_duyet.docx` |
| **G6** | Báo cáo cuối: chuỗi đáp án từng phần, câu độ chắc chắn trung bình/thấp, câu lỗi đề. **Dừng chờ người dùng duyệt docx**; sửa theo góp ý (sửa JSON rồi tạo lại docx) | Bảng ngắn |

**Thứ tự giao cho người dùng:** làm xong **một phần** (vd Exercise 1) → gửi docx phần đó ngay để người dùng duyệt sớm, rồi mới làm tiếp các phần sau (tránh làm hết rồi mới phát hiện sai khuôn). JSON chỉ trao cho người dùng nạp **sau khi họ duyệt**.

Người dùng có thể nhờ AI làm riêng một gói hoặc một phần; vẫn giữ nguyên khuôn.

**Chia lượt để khỏi bị cắt:** mỗi lượt trả lời tối đa **12 câu gói A** hoặc **12 câu gói C**; ghi cuối lượt "Đã xong câu a–b của <phần>; tiếp theo câu b+1…". Khối JSON luôn đóng đủ dấu `}`; **không nộp JSON cắt dở**.

---

## 4. GÓI A — DỊCH + LỜI GIẢI CHỮ (khuôn web đọc)

### 4.1 Khuôn một câu

Một đối tượng JSON; khóa là **số câu** trong phần ("1","2",…):

```json
{
 "1": {
  "a": "C",
  "q": "…",
  "vi": "…",
  "o": [{"v":"nghĩa A","pos":"mã"},{"v":"…","pos":"…"},{"v":"…","pos":"…"},{"v":"…","pos":"…"}],
  "w": {"từ chữ thường": "nghĩa theo ngữ cảnh"},
  "p": [["cụm nguyên văn", "nghĩa", "np"]],
  "target": {"t":"từ gạch chân","pos":"adj","v":"nghĩa"},
  "s": [{"k":"a","t":"câu a","vi":"nghĩa"}],
  "order": "b-c-a",
  "pre": {"t":"Dear Olivia,","vi":"Olivia thân mến,"},
  "post": {"t":"Best wishes,","vi":"Chúc bạn…"},
  "ex": {"a": ["ý 1","ý 2"], "n": {"A":"…","B":"…","D":"…"}, "t": "ghi nhớ"}
 }
}
```

| Trường | Bắt buộc | Quy tắc |
|---|---|---|
| `a` | luôn | Một chữ `A`–`D`, **tự giải đúng**; có đáp án chính thức thì dùng đúng đáp án đó |
| `vi` | luôn | Dịch **cả câu đã điền đáp án đúng**, tự nhiên. Đọc hiểu: dịch **câu hỏi**. Sắp xếp: dịch **cả đoạn đã xếp đúng** |
| `o` | luôn | **Đúng 4 phần tử** theo A→D. `v` = nghĩa tiếng Việt của đáp án (đáp án là cả câu thì dịch cả câu). `pos` = **một** mã ở mục 4.4. Đáp án `[I]`, `Paragraph 2`… → `pos:""` và `v` có thể là mô tả ngắn. Sắp xếp → `pos:"seq"`, `v:""` |
| `w` | luôn (trừ sắp xếp: chỉ từ khóa) | Nghĩa **mọi** từ tiếng Anh trong câu **và cả 4 đáp án**: chữ thường, giữ dấu nháy (`don't`, `parents'`), nghĩa **theo ngữ cảnh**, ngắn ≤ 6 từ, nhiều nghĩa ngăn bằng `; `. **Không bỏ mạo từ, giới từ.** Từ trong đáp án dài (câu) cũng đủ |
| `p` | khuyến khích | 3–8 cụm (collocation, phrasal verb, cấu trúc) **nằm nguyên văn trong câu đề (khi chỗ trống còn là `_____`)**: `[cụm, nghĩa, mã cụm]`. Web **tự bỏ** cụm không khớp nguyên văn → cụm **chứa đáp án đã điền** (vd *pull down*) **không đưa vào `p`**, mà giảng trong `ex.a` / `ex.t` |
| `q` | **chỉ khi đề không có câu riêng** (chỗ trống nằm trong đoạn văn) | Chép nguyên văn **câu chứa chỗ trống** trong đoạn, chỗ trống viết `_____`. Câu quá dài: chép mệnh đề chứa chỗ trống. Các trường hợp khác **bỏ khóa `q`** |
| `target` | chỉ syn/ant | Từ/cụm gạch chân `{t,pos,v}`; `t` chép đúng như đề |
| `s`,`order`,`pre`,`post` | chỉ sắp xếp | `s`: từng câu `a`–`e` (`k` chữ thường, `t` nguyên văn **bỏ tên người nói**, `vi`). `order` = thứ tự đúng dạng `b-c-a` và **phải trùng** phương án đúng. Lời chào/kết thư không đánh chữ cái → `pre`/`post` |
| `ex.a` | luôn | **Mảng 1–3 ý** (ý đầu: dấu hiệu ngữ pháp/vị trí/cấu trúc; ý sau: ngữ cảnh/nghĩa). Sắp xếp: mỗi phần tử một bước theo mạch (`b …`, `e …`, `c …`). Dùng `**đậm**` cho từ khóa |
| `ex.n` | luôn | **Đúng 3 chữ cái sai** (không có đáp án đúng). Mỗi lý do 1 câu ≤ 30 từ theo mẫu `từ (loại từ) nghĩa → vì sao sai` (sai từ loại / nghĩa / cấu trúc / trật tự / quá tuyệt đối / trái bài…). Cấm viết chung chung "sai nghĩa" |
| `ex.t` | luôn | **Một dòng** ghi nhớ (công thức/cụm), có `**đậm**`. Đề có lỗi hoặc nhiều đáp án đúng → ghi ở đây kèm **Độ chắc chắn** |

**Ký hiệu trong văn bản:** `**đậm**`, `*nghiêng*` cho tiếng Anh dẫn ra, `→` nối "dấu hiệu → kết luận". Không HTML, không xuống dòng trong chuỗi.

### 4.2 Ví dụ hoàn chỉnh — câu điền (blank)

*(Câu minh họa tự soạn, không phải đề thật.)*

Đề: *Better route planning increases transport ______ because fewer buses waste time.* — A. efficient · B. efficiently · C. efficiency · D. efficiencies

```json
"1": {
 "a": "C",
 "vi": "Việc lập tuyến tốt hơn làm tăng hiệu suất giao thông vì ít xe buýt lãng phí thời gian.",
 "o": [{"v":"hiệu quả","pos":"adj"},{"v":"một cách hiệu quả","pos":"adv"},{"v":"hiệu suất","pos":"n"},{"v":"các hiệu suất","pos":"npl"}],
 "w": {"better":"tốt hơn","route":"tuyến đường","planning":"việc lập kế hoạch","increases":"làm tăng","transport":"giao thông","because":"bởi vì","fewer":"ít hơn","buses":"xe buýt","waste":"lãng phí","time":"thời gian","efficient":"hiệu quả","efficiently":"một cách hiệu quả","efficiency":"hiệu suất","efficiencies":"các hiệu suất"},
 "p": [["route planning","việc lập tuyến đường","np"],["waste time","lãng phí thời gian","vp"],["fewer buses","ít xe buýt hơn","np"]],
 "ex": {
  "a": ["Chỗ trống đứng sau **transport** (n) và là tân ngữ của **increases** → cần một **danh từ** (cụm danh từ ghép).","Vế sau nói ít xe buýt lãng phí thời gian → điều được tăng là **hiệu suất**: *transport efficiency*."],
  "n": {"A":"*efficient* (adj) hiệu quả → tính từ không làm tân ngữ của *increases*.","B":"*efficiently* (adv) một cách hiệu quả → trạng từ không đứng sau danh từ để làm tân ngữ.","D":"*efficiencies* (npl) các hiệu suất → số nhiều, không hợp cụm *transport efficiency* nói chung."},
  "t": "**increase + N**: sau động từ cần danh từ → *transport* **efficiency**."
 }
}
```

### 4.3 Ví dụ rút gọn theo dạng khác (chỉ các trường đặc thù)

**Đồng/trái nghĩa** (Ex 7, 8; PT hỏi nghĩa của từ trong bài):
```json
"target": {"t":"alleviate","pos":"v","v":"làm giảm bớt"},
"ex": {"a":["**alleviate** (v) = làm dịu, giảm bớt; đề hỏi từ **ĐỒNG NGHĨA**.","Trong câu: giảm vấn đề nóng ở khu đông dân → cần từ nghĩa *giảm nhẹ*."],
       "n": {"A":"*increase* (v) tăng → trái nghĩa.","C":"*measure* (v) đo → không liên quan.","D":"*spread* (v) lan rộng → làm vấn đề nặng thêm."},
       "t":"**alleviate** ≈ ease, reduce, relieve."}
```
Trái nghĩa: nói rõ **bẫy là phương án đồng nghĩa** (ví dụ `"B":"*reduce* (v) giảm → ĐỒNG NGHĨA với từ gốc nên không phải đáp án (bẫy)."`). Nếu nhiều từ cùng nghĩa với từ gốc → ghi ở `ex.t`.

**Sắp xếp** (Ex 5; PT 13–17):
```json
"o": [{"v":"","pos":"seq"},{"v":"","pos":"seq"},{"v":"","pos":"seq"},{"v":"","pos":"seq"}],
"s": [{"k":"a","t":"…","vi":"…"},{"k":"b","t":"…","vi":"…"},{"k":"c","t":"…","vi":"…"}],
"order": "b-c-a",
"vi": "Bản dịch cả đoạn đã xếp đúng (giữ tên người nói).",
"ex": {"a":["**b** mở đầu: câu chào/giới thiệu chủ đề.","**c** đáp lại **b** (hỏi → đáp; *This/They* thay cho ý ở câu trước).","**a** kết: *Finally/Thank you*."],
       "n": {"A":"b-a-c: **a** (câu kết) đặt giữa → đứt mạch.","C":"c-b-a: **c** trả lời khi chưa có câu hỏi.","D":"a-c-b: **a** là câu kết nên không thể mở đoạn."},
       "t":"Hội thoại: chào → hỏi → đáp → cảm ơn; thư: chào → lý do → nội dung → kết."}
```
(`o[i].t` do web lấy từ đề; AI **không** viết lại `t` của phương án sắp xếp; chỉ bảo đảm `order` trùng phương án đúng.)

**Đọc hiểu** (PT 23–40): `a`, `vi` (dịch câu hỏi), `o[].v` (dịch từng phương án), `w` (từ trong câu hỏi và 4 phương án), `ex.a` có **bằng chứng**: *"Đoạn n: «trích < 15 từ»"* hoặc diễn đạt lại; `ex.n` nêu từng phương án sai là **trái bài / bài không nói / quá tuyệt đối / lệch đoạn**. Câu suy luận → ghi "bài không nói thẳng" + **Độ chắc chắn** ở `ex.t`.

### 4.4 Mã loại từ (`pos`) và loại cụm

`n, npl, adj, adv, v, vs, v23, v3, ving, inf, prep, part, phv, vp, np, adjp, advp, clause, conj, modal, det, pron, num, art` (+ `seq` cho phương án thứ tự câu).
Đáp án là **câu/mệnh đề** → `clause`; là cụm → `np/vp/phv/adjp/advp`; `[I]`…`[IV]`, `Paragraph n` → `""`.
Mã cụm trong `p` (phần tử thứ 3): `np | vp | phv | pp | adjp | advp | clause`.

### 4.5 Luật theo dạng bài (giải đúng trước, giải thích sau)

| Dạng | Cách giải | `ex.a` cần có | Bẫy |
|---|---|---|---|
| **Word form** (Ex 1) | Vị trí chỗ trống → từ loại cần (sau sở hữu cách/mạo từ → N; trước N → adj; sau be/linking → adj; bổ nghĩa V/adj → adv) → chọn dạng đúng nghĩa/số | Ý 1: vị trí → từ loại. Ý 2: dấu hiệu cụ thể (mạo từ, sở hữu, chủ ngữ số nhiều…) | Hậu tố gần giống (-ful/-ous/-al), số ít/nhiều, chủ động/bị động |
| **Preposition/Collocation** (Ex 2) | Cụm cố định chứa chỗ trống | Nêu cụm và nghĩa cả cụm | Cụm động từ (*look for/after/into*) khác nghĩa hoàn toàn |
| **Grammar** (Ex 3) | Gọi tên điểm ngữ pháp + **dấu hiệu** (thì, rút gọn mệnh đề, điều kiện, đảo ngữ, hòa hợp, so sánh, mệnh đề quan hệ…) | Tên điểm ngữ pháp + dấu hiệu | Rút gọn: to-V / V-ing / V3 |
| **Use of English** (Ex 4) | Đọc cả câu (và câu gần nhất) trước khi chọn; collocation, từ loại, ngữ nghĩa | Ý nghĩa của cả câu | Hai phương án cùng loại từ nhưng khác nghĩa |
| **Quảng cáo/tờ rơi** (Ex 6; PT 1–12) | Đọc **cả đoạn**; xét câu trước/sau; từ nối xét **quan hệ** (đối lập, nhân quả, ví dụ); trật tự cụm danh từ: danh từ chính đứng cuối | Quan hệ với câu trước/sau | Từ nối đổi nghĩa; cụm danh từ đảo trật tự |
| **Điền câu/mệnh đề** (PT 18–22) | (1) ngữ pháp: vị ngữ, V-ing chỉ kết quả, cụm đồng vị; (2) ý khớp **câu sau**; (3) không tuyệt đối hóa | Cả ba tiêu chí | *all/only/every*; đại từ mơ hồ; lệch ý với câu sau |
| **Sắp xếp** (Ex 5; PT 13–17) | Tìm câu mở (chào/chủ đề/câu hỏi), từ nối (*However, Finally*), đại từ chỉ lại (*This, They*), mốc thời gian | Mỗi câu a–e một bước; hội thoại hỏi → đáp; thư chào → lý do → nội dung → kết | Câu kết đặt giữa; câu đáp đứng trước câu hỏi |
| **Closest/Opposite** (Ex 7, 8; PT) | Nghĩa **trong ngữ cảnh** của từ gạch chân/được trích | Nghĩa từ gốc + từ loại + vì sao đáp án hợp ngữ cảnh | Trái nghĩa: **đừng chọn từ đồng nghĩa** |
| **Chi tiết / NOT mentioned / True** | Dò từng phương án với bài: "có / trái bài / bài không nói"; NOT: tìm ý **không hề xuất hiện** | Bằng chứng (đoạn + trích ngắn) | Từ tuyệt đối (*only, fully, mainly, all, generally*) |
| **Paraphrase** | Cặp từ tương đương từng chỗ (*tend to ≈ usually*) | Liệt kê cặp tương đương | Đổi nghĩa (trái nghĩa, đổi quan hệ nhân-quả, từ nối) |
| **Tham chiếu** (*it, them, this*) | Danh từ gần nhất, **cùng số ít/nhiều**, hợp nghĩa; *some X … others* = other X | Chỉ ra danh từ được thay thế | Phương án ở câu khác hoặc khác số |
| **Đoạn nào nói về…** | Ý chính của từng đoạn; **tiêu đề không phải đoạn**; đếm đoạn sao cho **mọi câu hỏi khớp**, ghi `ex.t` nếu đề ngắt đoạn lạ | Số đoạn + ý chính | Hai đoạn cùng nhắc chủ đề |
| **Chèn câu [I]–[IV]** | Đại từ/từ nối của câu cần chèn; mạch ý trước–sau | Vì sao vị trí đúng; mỗi vị trí sai một dòng | `[I]` là vị trí, **không phải "tôi"** |
| **Tóm tắt / ý chính** | Đủ ý chính (nguyên nhân – hậu quả – giải pháp), bao quát | Loại phương án quá hẹp/thừa/thiếu/sai nghĩa | Chỉ nêu một chi tiết |
| **Suy luận** | Chuỗi suy luận **có căn cứ trong bài** | "Bài không nói thẳng" + căn cứ | Bắt buộc ghi **Độ chắc chắn** |

### 4.6 Câu mơ hồ / lỗi đề
Chọn đáp án tốt nhất, và trong `ex.t` ghi: (1) vì sao chọn, (2) vì sao không chọn phương án gần đúng, (3) **Độ chắc chắn: cao / khá cao / trung bình / thấp**; trung bình/thấp thì thêm "nên đối chiếu đáp án giáo viên". Lỗi đề (đánh máy, hai đáp án đúng, thiếu dấu…) ghi thẳng, **không sửa im lặng**. Không bịa số trang, nguồn, "đáp án chính thức".

---

## 5. GÓI B — ĐOẠN VĂN (dịch từng câu, cả đoạn, nghĩa từng từ)

Cho **mỗi đoạn dùng chung** (khóa = số câu đầu của đoạn: Unit 3 `u3e6`: `1`,`7`; `u3pt`: `1`,`7`,`18`,`23`,`31`). Đoạn đã **điền đáp án đúng** (từ gói A) trước khi dịch; chỗ chưa điền thì dịch theo đáp án đúng.

```json
{
 "u3e6": {
  "1": {
   "psent": [
     {"k":"t","en":"Tiêu đề bài","vi":"Dịch tiêu đề"},
     {"k":"h","en":"Tiêu đề mục (dòng in đậm riêng)","vi":"…"},
     {"k":"p","s":[{"en":"Câu 1 của đoạn.","vi":"Dịch câu 1."},{"en":"Câu 2…","vi":"…"}]}
   ],
   "pvi": {"title_vi":"Dịch tiêu đề", "text_vi":"Dịch cả đoạn; mỗi đoạn một dòng (\\n), ĐÃ điền đáp án"},
   "pwd": {"w":{"từ":"nghĩa"}, "pos":{"từ":"mã"}, "p":[["cụm nguyên văn","nghĩa","np"]]}
  }
 }
}
```

Luật:
- `psent`: đi **đúng thứ tự** đoạn; dòng in đậm riêng ngắn = `h` (dòng đầu tiên là `t`); đoạn thường = `k:"p"` với **mỗi câu một phần tử** `{en,vi}`. **Không bỏ, không gộp, không tách câu.** Có thể bỏ mốc `[I] [II] [III] [IV]` ở bản dịch. Giữ nguyên tên riêng, tên tác phẩm.
- `pvi.text_vi`: nối bản dịch các câu; mỗi khối `p`/`h` một dòng.
- `pwd`: nghĩa + mã loại từ (mục 4.4) cho **mọi từ** trong đoạn (chữ thường, theo ngữ cảnh đoạn), kèm **8–15 cụm** `p` nằm nguyên văn trong đoạn.
- Đánh số đoạn "Paragraph n": tiêu đề không phải đoạn; đoạn 1 là đoạn đầu tiên sau tiêu đề (nếu đề ngắt khác, chọn cách đếm khớp tất cả câu hỏi, ghi chú).

---

## 6. GÓI C — LỜI GIẢI TRỰC QUAN (làm cho **mọi câu**)

Web hiển thị mỗi câu như bài thi cô khoanh: **lần lượt bôi sáng từng cụm** trong câu, kèm **nhãn nổi** ngắn phía trên; sau đó hiện đáp án đúng, rồi lý do loại 3 đáp án sai.

### 6.1 Khuôn một câu

```json
{
 "1": {
  "need": "danh từ số nhiều",
  "steps": [
   {"k":"form","hl":["that","_"],"bub":"that + ___ ⇒ DANH TỪ","t":"Chỗ trống: danh từ","b":"Chỗ trống đứng sau **that** (đó) → cần một **danh từ**."},
   {"k":"clue","hl":["laws"],"bub":"bổ nghĩa “laws” ⇒ ADJ","t":"Dấu hiệu: danh từ “laws”","b":"…"}
  ],
  "a": "**culture** (n) → *“respect each other’s culture”* = tôn trọng văn hóa của nhau.",
  "n": {"B":"cultural (adj): …","C":"cultured (adj): …","D":"culturally (adv): …"},
  "g": {"B":"Sai từ loại","C":"Sai nghĩa","D":"Sai từ loại"},
  "t": "each other’s + **N**."
 }
}
```

| Trường | Luật |
|---|---|
| `need` | Ngắn, nêu thứ cần điền (vd "tiểu từ đi với try", "danh từ số nhiều"). Nên có cho điền/ngữ pháp |
| `steps` | **2–4 bước**, mỗi bước một dấu hiệu **khác nhau**, xếp theo lập luận: dấu hiệu ngữ pháp/vị trí trước, ngữ cảnh/nghĩa sau. Không viết bước chỉ để lặp lại đáp án |
| `steps[].k` | `clue` = dấu hiệu cụ thể trong câu (từ khóa, mốc thời gian, từ đi kèm) · `form` = vị trí – từ loại – cấu trúc quanh chỗ trống · `mean` = nghĩa/ngữ cảnh |
| `steps[].hl` | Mảng cụm **chép nguyên văn từ câu** (`q` của gói A hoặc câu hỏi của đề): đúng hoa/thường và dấu nháy, **liền mạch**, ngắn 1–6 từ, không trùng giữa các bước. **Chỗ trống viết đúng `"_"`** (một gạch dưới), chỉ khi câu có chỗ trống. Bước không chỉ cụm cụ thể → `"hl":[]`. **Không tự thêm hay sửa chữ.** Ít nhất một bước phải có cụm |
| `steps[].bub` | Nhãn nổi **≤ 45 ký tự**, dạng "dấu hiệu ⇒ kết luận", **chỉ IN HOA từ khóa kết luận** |
| `steps[].t` | Tiêu đề bước **≤ 40 ký tự** ("Dấu hiệu: sở hữu cách") |
| `steps[].b` | 1–2 câu tiếng Việt tự nhiên nêu **vì sao**; in đậm 2–4 thuật ngữ bằng `**…**`; không `*` đơn, không HTML, không xuống dòng |
| `a` | Mở đầu bằng **đáp án đúng** kèm từ loại/nghĩa, rồi câu hoàn chỉnh ngắn hoặc nghĩa |
| `n` | **Đúng 3 đáp án sai** (không có đáp án đúng): "từ (loại từ): lý do thật" (sai từ loại/dạng/nghĩa/cấu trúc). Không chung chung |
| `g` | Nhãn lỗi ≤ 14 ký tự cho mỗi đáp án sai (`Sai cụm`, `Sai nghĩa`, `Sai thì`, `Sai cấu trúc`, `Sai quan hệ`, `Sai trật tự`, `Sai từ loại`, `Sai số`). **Không dùng `g` cho dạng từ loại (Ex 1)** |
| `t` | **Một dòng** ghi nhớ có `**đậm**` |

**Ràng buộc chung:** dùng **đúng** đáp án, nghĩa, từ loại của gói A; không bịa quy tắc; mọi câu phải có; không "…".

### 6.2 Luật theo dạng (bước nào bắt buộc, `hl` lấy ở đâu)

| Dạng | Bước & `hl` | `g` gợi ý |
|---|---|---|
| **Word form** (Ex 1) | Bước 1 `form`: `hl` = từ kề chỗ trống + `"_"`, nêu **từ loại cần**; các bước sau: dấu hiệu cụ thể (mạo từ, sở hữu, giới từ, trạng từ, chủ ngữ số nhiều) | *(không dùng `g`)* |
| **Preposition/Collocation** (Ex 2) | `clue` từ đứng trước/sau (cụm cố định); `form` chỗ trống | Sai cụm / Sai nghĩa / Sai cấu trúc |
| **Grammar** (Ex 3) | `clue` dấu hiệu thì/cấu trúc (từ chỉ thời gian, mệnh đề, chủ ngữ); `form` chỗ trống | Sai thì / Sai dạng / Sai cấu trúc / Sai nghĩa |
| **Use of English** (Ex 4), **Quảng cáo/tờ rơi** (Ex 6, PT 1–12), **điền câu** (PT 18–22) | `mean` là chính; từ nối nêu **quan hệ**; `hl` chỉ lấy từ **`q`** (câu chứa chỗ trống). Câu trước/sau chỗ trống nằm **ngoài `q`**: nhắc ý đó trong `b`, **không** đưa vào `hl` | Sai nghĩa / Sai quan hệ / Sai cấu trúc / Sai trật tự |
| **Sắp xếp** (Ex 5; PT 13–17) | `hl` dạng `"chữ-cái-câu:cụm"`, ví dụ `"b:Infants begin"` (cụm chép nguyên văn **từ đúng câu đó**, chữ cái thường). Bước: câu mở → câu kết → từ nối/đại từ liên kết → mốc thời gian/logic các câu giữa. Mỗi bước thêm `"lab"` ≤ 14 ký tự ("Mở: b", "Kết: d", "Giữa: e → c → a") và `"ico"` 1 emoji (🥇 🏁 🔗 🕒). **Không viết `slots`** (web tự tính) | Sai thứ tự / Sai mở – kết / Sai mốc thời gian |
| **Đồng nghĩa** (Ex 7; PT) | **Bước 1 bắt buộc** `k:"mean"`, `hl:[từ gạch chân]`, `bub:"từ = nghĩa"`, `t:"Từ gạch chân: từ"`, `b` nêu **từ** (loại) = **nghĩa** và nói đề hỏi **ĐỒNG NGHĨA**. Sau đó 1–2 bước ngữ cảnh/từ loại | Sai nghĩa |
| **Trái nghĩa** (Ex 8; PT) | Như trên nhưng đề hỏi **TRÁI NGHĨA**; `n` ghi rõ phương án **đồng nghĩa là bẫy** | `{"B":"Đồng nghĩa (bẫy)"}` nếu có |
| **Đọc hiểu** (PT 23–40) | `hl` chỉ lấy từ **câu hỏi** (cụm được hỏi, từ gạch chân, từ trong ngoặc kép, câu cần chèn). **Bằng chứng trong bài** trích ngắn (< 15 từ, `«…»`) đặt trong `b`: "Đoạn n: «…»". Bước 1 thường `clue` (từ/cụm được hỏi), bước 2 `mean` (căn cứ trong bài), bước 3 (nếu cần) loại bẫy | Sai nghĩa / Trái bài / Bài không nói / Quá tuyệt đối / Lệch đoạn |
| ↳ NOT mentioned | `hl` = cụm "NOT mentioned", "paragraph n"; `b` liệt kê 3 ý **có** trong bài và ý **không** có | Có trong bài |
| ↳ Tham chiếu (*it, them*) | `hl` = đại từ trong câu hỏi; `b` chỉ ra danh từ được thay thế, **cùng số** | Sai số / Sai quy chiếu |
| ↳ Đoạn nào nói về | `hl` = từ khóa của câu hỏi; `b` ý chính từng đoạn | Sai đoạn |
| ↳ Chèn câu | `hl` = đại từ/từ nối của câu cần chèn (vd *AI, then,*); `b` mạch ý trước–sau; `n` mỗi vị trí sai một lý do | Đứt mạch |
| ↳ Tóm tắt / Suy luận | `hl` = từ khóa câu hỏi; `b` nêu ý chính/căn cứ; `n` loại quá hẹp/thừa/sai nghĩa/quá tuyệt đối | Quá hẹp / Quá rộng / Không có căn cứ |

### 6.3 Ví dụ — đồng nghĩa (bước 1 bắt buộc theo khuôn)

```json
"3": {
 "steps": [
  {"k":"mean","hl":["alleviate"],"bub":"alleviate = làm giảm bớt","t":"Từ gạch chân: alleviate","b":"**alleviate** (v) = **làm giảm bớt, làm dịu**. Đề yêu cầu tìm từ **ĐỒNG NGHĨA**."},
  {"k":"clue","hl":["the heat problem"],"bub":"giảm vấn đề nóng ⇒ ease","t":"Ngữ cảnh: vấn đề nóng","b":"Cây xanh trên mái làm **giảm** vấn đề nóng ở khu đông dân → từ cần có nghĩa **giảm nhẹ**."}
 ],
 "a": "**ease** (v) = làm dịu → *alleviate ≈ ease*.",
 "n": {"A":"increase (v) tăng: trái nghĩa với giảm.","B":"measure (v) đo: không liên quan.","D":"spread (v) lan: làm vấn đề nặng thêm."},
 "g": {"A":"Sai nghĩa","B":"Sai nghĩa","D":"Sai nghĩa"},
 "t": "**alleviate ≈ ease / reduce / relieve**."
}
```
*(Minh họa tự soạn.)*

---

## 7. NGUYÊN TẮC CHẤT LƯỢNG (áp cho cả A, B, C)

1. **Đúng**: đáp án tự giải 2 lần; bằng chứng nằm trong bài; **mỗi phương án sai có lỗi cụ thể**. Không giả vờ chắc chắn.
2. **Đủ**: mọi câu, mọi từ trong câu và 4 đáp án (`w`), mọi đoạn văn, mọi câu trực quan. Đếm lại số khóa của từng phần với mục 2.
3. **Dễ hiểu**: tiếng Việt tự nhiên, hợp học sinh lớp 11; thuật ngữ nặng kèm ví dụ; ngắn, đúng trọng tâm; không rao giảng.
4. **Nhất quán giữa các gói**: đáp án ở A, `a` và `n` ở C phải khớp nhau; không có câu đáp án A mà trực quan giải thích đáp án B.
5. Từ trong `w`/`hl` dùng **dấu nháy thẳng `'`**; web so khớp chữ, không so khớp dấu cong.
6. Trích bài đọc **< 15 từ**, mỗi lần một đoạn ngắn; còn lại diễn đạt lại. Không bịa nguồn/số trang/STT.
7. Chép đề **nguyên văn** (kể cả lỗi); chuẩn hóa chỉ hình thức (bỏ số trang, "The end"; chỗ trống viết `______`).

---

## 7B. CHUẨN CHẤT LƯỢNG "SIÊU CHI TIẾT, ĐÚNG TRỌNG TÂM" (BẮT BUỘC)

### 7B.1 Năm câu hỏi mọi lời giải phải trả lời được
Một học sinh trung bình đọc xong phải **tự làm được câu tương tự**. Vì vậy mỗi câu phải trả lời đủ:
1. **Dấu hiệu nào trong câu** cho biết cần loại từ/dạng/cấu trúc này? (chỉ đích danh từ/cụm trong câu)
2. **Vì sao đáp án đúng hợp** về ngữ pháp **và** về nghĩa? (nêu nghĩa cụ thể, không nói "hợp ngữ cảnh" chung chung)
3. **Vì sao TỪNG đáp án sai, sai ở đâu?** (từ loại + nghĩa + lỗi cụ thể; không có "sai nghĩa" trơ trọi)
4. **Quy tắc nào dùng lại được** cho câu sau? (một dòng ghi nhớ)
5. **Cả câu nghĩa là gì?** (dịch tự nhiên đã điền đáp án)

### 7B.2 "Không thừa": mỗi chữ phải phục vụ một trong 5 câu hỏi trên
- **Cấm** lặp lại nguyên câu đề, lời mở ("Ta thấy rằng…"), lời kết ("Vậy đáp án là…"), "như vậy", "nói chung", kiến thức ngoài lề không giúp làm câu này.
- **Cấm** lý do tròn vòng: "vì đáp án này đúng", "vì hợp nghĩa", "vì nó là từ loại phù hợp" mà không nói **từ loại gì, vì sao, dựa vào chữ nào**.
- **Cấm** bịa quy tắc/nghĩa; không chắc thì ghi **Độ chắc chắn** ở `ex.t`.
- **Định dạng chữ:** chỉ `**đậm**` hoặc `*nghiêng*`, **không lồng nhau** (không viết `***…***` hay `*… **…** …*`): web và docx hiển thị sai.
- Mỗi **ý** theo công thức **[dấu hiệu cụ thể] → [kết luận] → [vì sao]**; một ý một dấu hiệu.

### 7B.3 Định lượng (script mục 8 cảnh báo khi lệch)
| Thành phần | Mức yêu cầu |
|---|---|
| `ex.a` | **2–3 ý**; mỗi ý 25–50 từ; ý 1 = dấu hiệu ngữ pháp/vị trí; ý 2 = nghĩa/ngữ cảnh; (ý 3 = quy tắc hoặc cấu trúc nếu cần); in đậm 2–4 từ khóa |
| `ex.n` | **đúng 3 lý do**, mỗi lý do 15–35 từ: *từ (loại từ) nghĩa → lỗi cụ thể* |
| `ex.t` | **1 dòng ≤ 25 từ**, có `**đậm**`; ưu tiên công thức/so sánh các cụm dễ nhầm |
| `w` | **mọi từ** của câu và 4 đáp án; nghĩa ≤ 6 từ, theo ngữ cảnh |
| `steps` (gói C) | **3–4 bước** (đồng/trái nghĩa 2 bước); `b` = 2 câu (25–45 từ), nêu dấu hiệu → kết luận → lý do |
| `bub` | ≤ 45 ký tự, "dấu hiệu ⇒ kết luận", IN HOA từ khóa kết luận |

### 7B.4 Bảng XẤU → TỐT (AI hay mắc nhất)
| | ❌ XẤU (bị làm lại) | ✅ TỐT |
|---|---|---|
| `ex.a` ý 1 | "Đáp án B đúng vì phù hợp ngữ pháp." | "Chỗ trống đứng sau động từ **move** và **more** → cần **trạng từ** bổ nghĩa cho động từ; trạng từ của *smooth* là **smoothly**." |
| `ex.n` | "A: sai nghĩa." | "*smooth* (adj) trơn tru → tính từ chỉ bổ nghĩa cho danh từ/đứng sau *be*; sau động từ *move* cần trạng từ." |
| `ex.n` (đọc hiểu) | "C: không đúng." | "*students* → bài nói *students* là tân ngữ của *attract*, không phải chủ ngữ của *hope* nên không phải đáp án." |
| `steps[].b` | "Đây là dấu hiệu của đáp án đúng." | "**through crowded streets** mô tả hoàn cảnh xe chạy → từ cần điền nói về **cách** di chuyển → dạng trạng từ." |
| `bub` | "Đáp án đúng" | "move more + ___ ⇒ TRẠNG TỪ" |
| `ex.t` | "Học thuộc từ vựng này." | "**V + more + adv(-ly)**: *move more smoothly*." |
| `hl` | `["moving more smoothly"]` (sửa chữ/đáp án đã điền) | `["move","more","_"]` (chép đúng đề, chỗ trống là `"_"`) |
| `w` | bỏ *the, to, of, a* | có đủ: `"the":"(mạo từ xác định)"`, `"to":"để; (to + V)"` |
| Gói C | làm 3 câu mẫu rồi "…tương tự" | **làm hết từng câu**, không có "tương tự", không "…" |

### 7B.5 Tự phản biện trước khi chốt mỗi câu (bắt buộc)
1. Xóa thử từng câu trong `ex.a`/`b`: mất ý thì giữ, không mất thì **xóa** (thừa).
2. Từng lý do trong `ex.n` có nêu **từ loại + nghĩa + lỗi cụ thể** chưa?
3. Học sinh yếu đọc xong có biết **nhìn chữ nào trong câu** để làm câu tương tự không?
4. `a` ở gói A và đáp án ở gói C có **cùng một đáp án** không?
5. Đã chạy script mục 8 và sửa hết ✗ lẫn ⚠ chưa?

---

## 7C. KHO 11 CẶP MẪU VÀNG (gói A + gói C) — viết đúng độ chi tiết này

Các mẫu dưới đây tự soạn (không phải đề thật), **đã chạy qua script mục 8: 0 lỗi, 0 cảnh báo**. Với mỗi dạng bài: bắt chước **độ dài, cách chia ý, cách nêu dấu hiệu, cách loại từng đáp án**. Để gọn, mỗi mẫu chỉ in một câu; câu thật phải đủ mọi trường như mẫu.
Mỗi mẫu gồm: **Đề** (nguyên văn) → **gói A** (dịch + nghĩa từ + lời giải chữ) → **gói C** (lời giải trực quan). Với câu điền trong đoạn văn, gói A có thêm `q`.

### Mẫu 1 — Word form (Exercise 1)

**Đề:** Smart traffic lights help drivers move more ______ through crowded streets.

**A.** smooth  **B.** smoothly  **C.** smoothness  **D.** smoothen

**Gói A**

```json
{
 "a": "B",
 "vi": "Đèn giao thông thông minh giúp tài xế di chuyển trôi chảy hơn qua những con phố đông đúc.",
 "o": [{"v": "trơn tru; êm", "pos": "adj"}, {"v": "một cách trơn tru", "pos": "adv"}, {"v": "sự trơn tru", "pos": "n"}, {"v": "làm cho trơn tru", "pos": "v"}],
 "w": {"smart": "thông minh", "traffic": "giao thông", "lights": "đèn", "help": "giúp", "drivers": "tài xế", "move": "di chuyển", "more": "hơn; nhiều hơn", "through": "xuyên qua", "crowded": "đông đúc", "streets": "đường phố", "smooth": "trơn tru; êm", "smoothly": "một cách trơn tru", "smoothness": "sự trơn tru", "smoothen": "làm cho trơn tru"},
 "p": [["traffic lights", "đèn giao thông", "np"], ["Smart traffic lights", "đèn giao thông thông minh", "np"], ["crowded streets", "những con phố đông đúc", "np"]],
 "ex": {
  "a": ["Chỗ trống đứng sau động từ **move** và từ **more** → cần một **trạng từ** bổ nghĩa cho động từ (*move more + adv* = di chuyển … hơn). Trạng từ của *smooth* là **smoothly** (thêm **-ly**).",
        "Về nghĩa: đèn thông minh giúp xe **không bị dừng đột ngột**, đi **trôi chảy** hơn → *move smoothly* = di chuyển trơn tru, đúng mục đích của đèn giao thông thông minh.",
        "Cấu trúc so sánh hơn của trạng từ đuôi -ly: **more + adv** (*more smoothly*), không thêm -er."],
  "n": {"A": "*smooth* (adj) trơn tru → tính từ chỉ bổ nghĩa cho danh từ hoặc đứng sau *be/linking verb*; sau động từ thường *move* ta cần trạng từ để nói cách di chuyển.",
        "C": "*smoothness* (n) sự trơn tru → danh từ không thể bổ nghĩa cho động từ *move*, cũng không đi sau *more* trong cấu trúc so sánh này.",
        "D": "*smoothen* (v) làm cho trơn tru → là động từ nguyên mẫu; câu đã có động từ chính *help … move*, thêm một động từ nữa ở vị trí này là sai cấu trúc."},
  "t": "**V + more + adv** (-ly): *move more smoothly*; tính từ → trạng từ thêm **-ly**."
 }
}
```

**Gói C**

```json
{
 "need": "trạng từ bổ nghĩa cho động từ",
 "steps": [
   {"k": "form", "hl": ["move", "more", "_"], "bub": "move more + ___ ⇒ TRẠNG TỪ", "t": "Chỗ trống: trạng từ", "b": "Chỗ trống đứng sau động từ **move** và từ **more** → vị trí này cần **trạng từ** bổ nghĩa cho động từ, không phải tính từ hay danh từ."},
   {"k": "clue", "hl": ["through crowded streets"], "bub": "qua phố đông ⇒ nói CÁCH di chuyển", "t": "Dấu hiệu: hoàn cảnh di chuyển", "b": "Cụm **through crowded streets** mô tả hoàn cảnh xe chạy → từ cần điền nói về **cách** xe di chuyển (trôi chảy hay ùn tắc) → dạng trạng từ."},
   {"k": "mean", "hl": ["Smart traffic lights", "help drivers"], "bub": "đèn thông minh giúp ⇒ chạy TRÔI CHẢY", "t": "Dấu hiệu về nghĩa", "b": "**Smart traffic lights help drivers** … → công dụng tích cực: giúp xe đi **trơn tru** hơn → trạng từ **smoothly**."}
 ],
 "a": "**smoothly** (adv) → *move more smoothly* = di chuyển trôi chảy hơn.",
 "n": {"A": "smooth (adj): tính từ, không dùng để bổ nghĩa cho động từ *move*.", "C": "smoothness (n): danh từ, không đứng sau *move more* để chỉ cách thức.", "D": "smoothen (v): động từ nguyên mẫu, câu đã có động từ chính nên không thể thêm."},
 "t": "**more + adv(-ly)**: tính từ → trạng từ thêm **-ly**."
}
```

### Mẫu 2 — Preposition / cụm động từ (Exercise 2)

**Đề:** The council plans to pull ______ the old bus station and build a green park there.

**A.** over  **B.** down  **C.** off  **D.** through

**Gói A**

```json
{
 "a": "B",
 "vi": "Hội đồng thành phố dự định phá dỡ bến xe buýt cũ và xây một công viên xanh ở đó.",
 "o": [{"v": "tấp xe vào lề", "pos": "part"}, {"v": "phá dỡ (pull down)", "pos": "part"}, {"v": "làm thành công (pull off)", "pos": "part"}, {"v": "vượt qua (pull through)", "pos": "part"}],
 "w": {"the": "(mạo từ xác định)", "council": "hội đồng (thành phố)", "plans": "dự định", "to": "để; (to + V)", "pull": "kéo", "old": "cũ", "bus": "xe buýt", "station": "bến; nhà ga", "and": "và", "build": "xây dựng", "a": "một", "green": "xanh; thân thiện môi trường", "park": "công viên", "there": "ở đó", "over": "qua; kết thúc", "down": "xuống; sập", "off": "tắt; rời khỏi", "through": "xuyên qua; vượt qua"},
 "p": [["the old bus station", "bến xe buýt cũ", "np"], ["build a green park", "xây một công viên xanh", "vp"], ["green park", "công viên xanh", "np"]],
 "ex": {
  "a": ["Chỗ trống đứng ngay sau **pull** và trước tân ngữ **the old bus station** (một công trình) → cần một tiểu từ tạo cụm động từ đi với công trình. **pull down** = **phá dỡ** (tòa nhà, công trình).",
        "Vế sau **and build a green park there** (xây công viên ngay tại đó) cho thấy phải **dỡ bỏ cái cũ trước** rồi mới xây cái mới → hành động ở chỗ trống là *phá bỏ* → khớp **pull down**."],
  "n": {"A": "*pull over* (phv) tấp xe vào lề → chỉ dùng cho phương tiện đang chạy, không đi với tân ngữ là một công trình.",
        "C": "*pull off* (phv) làm thành công một việc khó → nghĩa này không liên quan đến việc dỡ bỏ bến xe.",
        "D": "*pull through* (phv) vượt qua bệnh tật/khó khăn → thường không có tân ngữ là công trình, và không mang nghĩa phá dỡ."},
  "t": "**pull down** = phá dỡ; **pull over** = tấp xe; **pull off** = làm thành công; **pull through** = vượt qua."
 }
}
```

**Gói C**

```json
{
 "need": "tiểu từ đi với “pull”",
 "steps": [
   {"k": "form", "hl": ["pull", "_"], "bub": "pull + ___ ⇒ CỤM ĐỘNG TỪ", "t": "Chỗ trống: tiểu từ", "b": "Chỗ trống đứng ngay sau động từ **pull** → cần một **tiểu từ** tạo thành cụm động từ; mỗi tiểu từ tạo ra một nghĩa hoàn toàn khác nhau."},
   {"k": "clue", "hl": ["the old bus station"], "bub": "tân ngữ là CÔNG TRÌNH cũ", "t": "Dấu hiệu: tân ngữ", "b": "Tân ngữ là **the old bus station** (công trình cũ) → loại các cụm chỉ dành cho xe cộ (**pull over**) hoặc cho hoàn cảnh (**pull through**, **pull off**)."},
   {"k": "mean", "hl": ["build a green park there"], "bub": "xây mới tại chỗ ⇒ phải PHÁ cái cũ", "t": "Dấu hiệu về nghĩa", "b": "Vế sau **build a green park there** (xây công viên ngay tại đó) → trước hết phải **phá bỏ** bến cũ → cụm **pull down**."}
 ],
 "a": "**down** (tiểu từ) → *pull down the old bus station* = phá dỡ bến xe buýt cũ.",
 "n": {"A": "over (tiểu từ): “pull over” là tấp xe vào lề, không đi với một công trình.", "C": "off (tiểu từ): “pull off” là làm thành công, không mang nghĩa phá dỡ.", "D": "through (tiểu từ): “pull through” là vượt qua khó khăn, không hợp tân ngữ."},
 "g": {"A": "Sai đối tượng", "C": "Sai nghĩa", "D": "Sai nghĩa"},
 "t": "**pull down** = phá dỡ; **pull over** = tấp xe."
}
```

### Mẫu 3 — Grammar — điều kiện hỗn hợp (Exercise 3)

**Đề:** If the city ______ more cycle lanes last year, fewer students would be riding on dangerous roads now.

**A.** built  **B.** had built  **C.** would build  **D.** has built

**Gói A**

```json
{
 "a": "B",
 "vi": "Nếu năm ngoái thành phố đã xây thêm nhiều làn đường cho xe đạp, thì bây giờ sẽ có ít học sinh phải đi trên những con đường nguy hiểm hơn.",
 "o": [{"v": "đã xây (quá khứ đơn)", "pos": "v23"}, {"v": "đã xây (quá khứ hoàn thành)", "pos": "vp"}, {"v": "sẽ xây", "pos": "vp"}, {"v": "đã xây (hiện tại hoàn thành)", "pos": "vp"}],
 "w": {"if": "nếu", "the": "(mạo từ xác định)", "city": "thành phố", "more": "nhiều hơn", "cycle": "xe đạp", "lanes": "làn đường", "last": "trước; vừa qua", "year": "năm", "fewer": "ít hơn", "students": "học sinh", "would": "sẽ (giả định)", "be": "thì; là", "riding": "đi (xe)", "on": "trên", "dangerous": "nguy hiểm", "roads": "con đường", "now": "bây giờ", "built": "đã xây", "had": "đã (trợ động từ quá khứ hoàn thành)", "build": "xây", "has": "đã (trợ động từ hiện tại hoàn thành)"},
 "p": [["cycle lanes", "làn đường dành cho xe đạp", "np"], ["last year", "năm ngoái", "advp"], ["would be riding", "sẽ đang đi (xe)", "vp"]],
 "ex": {
  "a": ["Mệnh đề *if* có mốc **last year** (quá khứ đã qua) và nói điều **trái với sự thật** (thành phố đã không xây) → dùng **quá khứ hoàn thành**: *had + V3* = **had built**.",
        "Vế chính **would be riding … now** nói **kết quả ở hiện tại** (mốc **now**) → đây là câu điều kiện **hỗn hợp loại 3–2**: *If + had V3 (quá khứ), would + V (hiện tại)*."],
  "n": {"A": "*built* (V2) → kiểu *If + V2, would V* là điều kiện loại 2 (giả định ở hiện tại); mốc **last year** nằm ở quá khứ nên không phù hợp.",
        "C": "*would build* → không dùng *would* trong mệnh đề *if* của câu điều kiện; *would* chỉ đứng ở vế chính.",
        "D": "*has built* (hiện tại hoàn thành) → không dùng trong mệnh đề *if* trái sự thật ở quá khứ, và **last year** là mốc quá khứ cụ thể, không đi với hiện tại hoàn thành."},
  "t": "**Mixed 3–2:** *If + had V3 (mốc quá khứ), would + V (mốc now)*."
 }
}
```

**Gói C**

```json
{
 "need": "dạng động từ của mệnh đề If",
 "steps": [
   {"k": "clue", "hl": ["last year"], "bub": "last year ⇒ mốc QUÁ KHỨ", "t": "Dấu hiệu: mốc thời gian", "b": "**last year** là mốc **quá khứ đã qua** → hành động trong mệnh đề *if* thuộc quá khứ, nên không thể dùng hiện tại hoàn thành hay *would*."},
   {"k": "form", "hl": ["If the city", "_"], "bub": "If + S + ___ ⇒ HAD + V3", "t": "Mệnh đề If: dạng động từ", "b": "Mệnh đề *If* nói điều **trái với sự thật ở quá khứ** (thành phố đã không xây) → dùng **quá khứ hoàn thành** *had + V3*, tức **had built**."},
   {"k": "clue", "hl": ["would be riding", "now"], "bub": "would + V, now ⇒ KẾT QUẢ hiện tại", "t": "Vế chính: kết quả hiện tại", "b": "Vế chính **would be riding … now** nói kết quả ở **hiện tại** → đây là câu điều kiện **hỗn hợp 3–2**; vế *if* vẫn phải là **had V3**."}
 ],
 "a": "**had built** (quá khứ hoàn thành) → *If the city had built…* = nếu thành phố đã xây…",
 "n": {"A": "built (V2): thì quá khứ đơn tạo điều kiện loại 2, không hợp mốc last year.", "C": "would build: không dùng would trong mệnh đề if.", "D": "has built (hiện tại hoàn thành): không đi với mốc quá khứ cụ thể last year."},
 "g": {"A": "Sai thì", "C": "Sai cấu trúc", "D": "Sai thì"},
 "t": "**If + had V3, would + V (now)**."
}
```

### Mẫu 4 — Use of English — cụm động từ theo ngữ cảnh (Exercise 4)

**Đề:** In just two months, many commuters ______ driving to work and started taking the new tram.

**A.** gave up  **B.** kept on  **C.** looked after  **D.** set up

**Gói A**

```json
{
 "a": "A",
 "vi": "Chỉ trong hai tháng, nhiều người đi làm hằng ngày đã bỏ việc lái xe đi làm và bắt đầu đi tàu điện mới.",
 "o": [{"v": "từ bỏ", "pos": "phv"}, {"v": "tiếp tục", "pos": "phv"}, {"v": "chăm sóc", "pos": "phv"}, {"v": "thành lập; dựng lên", "pos": "phv"}],
 "w": {"in": "trong", "just": "chỉ", "two": "hai", "months": "tháng", "many": "nhiều", "commuters": "người đi làm hằng ngày", "driving": "lái xe", "to": "đến", "work": "nơi làm việc", "and": "và", "started": "bắt đầu", "taking": "đi (bằng); lấy", "the": "(mạo từ xác định)", "new": "mới", "tram": "tàu điện", "gave": "đã đưa; (gave up) từ bỏ", "up": "lên; (give up) từ bỏ", "kept": "đã giữ; tiếp tục", "on": "tiếp tục", "looked": "đã nhìn", "after": "sau; (look after) chăm sóc", "set": "đặt"},
 "p": [["In just two months", "chỉ trong hai tháng", "advp"], ["started taking", "bắt đầu đi (bằng)", "vp"], ["the new tram", "tàu điện mới", "np"]],
 "ex": {
  "a": ["Sau chỗ trống là **driving** (V-ing) → cần cụm động từ đi được với V-ing và chỉ việc **chấm dứt** thói quen: **give up + V-ing** = từ bỏ làm việc gì.",
        "Vế sau **and started taking the new tram** (và bắt đầu đi tàu điện) cho thấy hai hành động nối tiếp: **bỏ** cách đi cũ rồi **bắt đầu** cách đi mới."],
  "n": {"B": "*kept on* (phv) tiếp tục → ngược nghĩa: nếu họ vẫn tiếp tục lái xe thì không thể “bắt đầu đi tàu điện” như vế sau.",
        "C": "*looked after* (phv) chăm sóc → đi với người/vật cần chăm sóc, không đi với *driving to work* (một thói quen).",
        "D": "*set up* (phv) thành lập, dựng lên → dùng với tổ chức/thiết bị, không hợp với *driving to work*."},
  "t": "**give up + V-ing** = bỏ (thói quen); **keep on + V-ing** = tiếp tục."
 }
}
```

**Gói C**

```json
{
 "need": "cụm động từ chỉ việc chấm dứt thói quen",
 "steps": [
   {"k": "form", "hl": ["_", "driving"], "bub": "___ + V-ing ⇒ CỤM ĐỘNG TỪ", "t": "Chỗ trống: cụm động từ + V-ing", "b": "Sau chỗ trống là **driving** (V-ing) → cần cụm động từ đi được với V-ing; trong 4 đáp án chỉ **gave up** và **kept on** đi với V-ing."},
   {"k": "clue", "hl": ["and started taking the new tram"], "bub": "bắt đầu cách MỚI ⇒ đã BỎ cách cũ", "t": "Dấu hiệu: hành động nối tiếp", "b": "**started taking the new tram** (bắt đầu đi tàu điện) → trước đó họ đã **ngừng** lái xe; nếu họ *kept on* lái xe thì không thể “bắt đầu” cách khác."},
   {"k": "mean", "hl": ["In just two months", "many commuters"], "bub": "2 tháng, nhiều người ⇒ ĐỔI thói quen", "t": "Dấu hiệu về nghĩa", "b": "**In just two months, many commuters** … → nói về sự **thay đổi** thói quen trong thời gian ngắn → hợp nghĩa **gave up** (từ bỏ)."}
 ],
 "a": "**gave up** (phv) → *gave up driving to work* = đã bỏ việc lái xe đi làm.",
 "n": {"B": "kept on (phv): nghĩa là tiếp tục, trái với việc bắt đầu đi tàu điện.", "C": "looked after (phv): chăm sóc, không đi với thói quen lái xe.", "D": "set up (phv): thành lập, không hợp tân ngữ driving to work."},
 "g": {"B": "Sai nghĩa", "C": "Sai cụm", "D": "Sai cụm"},
 "t": "**give up + V-ing** = từ bỏ; **keep on + V-ing** = tiếp tục."
}
```

### Mẫu 5 — Điền từ nối trong đoạn văn (Exercise 6 / Practice Test 1–12) — câu KHÔNG có q riêng trong đề

Đoạn: *Many cities invest in bike lanes. (1) ______, some residents still prefer driving because bike routes feel unsafe.*

**Đề:** ______, some residents still prefer driving because bike routes feel unsafe.

**A.** Therefore  **B.** However  **C.** For example  **D.** In addition

**Gói A**

```json
{
 "a": "B",
 "q": "_____, some residents still prefer driving because bike routes feel unsafe.",
 "vi": "Nhiều thành phố đầu tư làm làn đường cho xe đạp. Tuy nhiên, một số cư dân vẫn thích lái xe vì các tuyến đường xe đạp có vẻ không an toàn.",
 "o": [{"v": "vì vậy", "pos": "conj"}, {"v": "tuy nhiên", "pos": "conj"}, {"v": "ví dụ", "pos": "clause"}, {"v": "ngoài ra", "pos": "clause"}],
 "w": {"some": "một số", "residents": "cư dân", "still": "vẫn", "prefer": "thích hơn", "driving": "lái xe", "because": "bởi vì", "bike": "xe đạp", "routes": "tuyến đường", "feel": "có cảm giác", "unsafe": "không an toàn", "therefore": "vì vậy", "however": "tuy nhiên", "for": "cho; (for example) ví dụ", "example": "ví dụ", "in": "trong; (in addition) ngoài ra", "addition": "sự bổ sung"},
 "p": [["some residents", "một số cư dân", "np"], ["prefer driving", "thích lái xe hơn", "vp"], ["feel unsafe", "có cảm giác không an toàn", "vp"]],
 "ex": {
  "a": ["Câu trước nói các thành phố **đầu tư làm làn xe đạp** (hướng tích cực); câu có chỗ trống nói **một số cư dân vẫn thích lái xe** (ngược với kỳ vọng) → hai ý **đối lập** → cần từ nối chỉ **đối lập/nhượng bộ**: **However** (tuy nhiên).",
        "Từ **still** (vẫn) trong chính câu có chỗ trống xác nhận có điều **trái với mong đợi** so với ý trước → đúng quan hệ nhượng bộ."],
  "n": {"A": "*Therefore* (conj) vì vậy → chỉ kết quả: “đầu tư làm làn xe đạp nên cư dân vẫn lái xe” là vô lý.",
        "C": "*For example* (cụm) ví dụ → dẫn ví dụ minh họa cho ý trước, nhưng câu này không phải ví dụ của việc đầu tư làm làn xe đạp.",
        "D": "*In addition* (cụm) ngoài ra → bổ sung ý cùng hướng, trong khi hai câu này ngược hướng nhau."},
  "t": "**However** = đối lập; **Therefore** = kết quả; **For example** = ví dụ; **In addition** = bổ sung."
 }
}
```

**Gói C**

```json
{
 "need": "từ nối chỉ quan hệ đối lập",
 "steps": [
   {"k": "form", "hl": ["_"], "bub": "đầu câu + dấu phẩy ⇒ TỪ NỐI", "t": "Chỗ trống: từ nối đầu câu", "b": "Chỗ trống đứng **đầu câu**, theo sau là dấu phẩy → cần một **từ nối** thể hiện quan hệ giữa câu này và câu trước (*Many cities invest in bike lanes.*)."},
   {"k": "clue", "hl": ["still"], "bub": "still ⇒ điều TRÁI mong đợi", "t": "Dấu hiệu: “still”", "b": "**still** (vẫn) cho thấy kết quả **không như mong đợi**: các thành phố đã làm làn xe đạp mà cư dân **vẫn** thích lái xe → quan hệ **đối lập**."},
   {"k": "mean", "hl": ["some residents", "prefer driving"], "bub": "cư dân thích lái xe ⇒ NGƯỢC ý trước", "t": "Dấu hiệu về nghĩa", "b": "Câu trước: thành phố đầu tư cho **xe đạp**; câu này: **một số cư dân thích lái xe** → hai ý đi ngược chiều nhau → dùng **However**."}
 ],
 "a": "**However** (conj) → “Tuy nhiên, một số cư dân vẫn thích lái xe…”",
 "n": {"A": "Therefore (conj): chỉ kết quả, không hợp vì hai ý ngược nhau.", "C": "For example (cụm): dẫn ví dụ, câu này không phải ví dụ cho ý trước.", "D": "In addition (cụm): bổ sung cùng hướng, trong khi hai câu đối lập."},
 "g": {"A": "Sai quan hệ", "C": "Sai quan hệ", "D": "Sai quan hệ"},
 "t": "**However** = đối lập (trái mong đợi)."
}
```

### Mẫu 6 — Sắp xếp hội thoại (Exercise 5 / Practice Test 13–17)

**Đề:** a. Mia: Because it lets city officials test ideas on a digital map before changing real streets.  
b. Mia: Have you heard about the city's new digital twin project?  
c. Ken: Not yet. What makes it so special?

**A.** c-b-a  **B.** b-c-a  **C.** b-a-c  **D.** a-c-b

**Gói A**

```json
{
 "a": "B",
 "vi": "Mia: Bạn đã nghe về dự án “bản sao số” mới của thành phố chưa? — Ken: Chưa. Điều gì khiến nó đặc biệt vậy? — Mia: Vì nó cho phép các quan chức thành phố thử ý tưởng trên bản đồ số trước khi thay đổi những con phố thật.",
 "o": [{"v": "", "pos": "seq"}, {"v": "", "pos": "seq"}, {"v": "", "pos": "seq"}, {"v": "", "pos": "seq"}],
 "w": {"digital": "số; kỹ thuật số", "twin": "bản sao; sinh đôi", "officials": "quan chức", "special": "đặc biệt", "test": "thử nghiệm"},
 "s": [{"k": "a", "t": "Because it lets city officials test ideas on a digital map before changing real streets.", "vi": "Vì nó cho phép các quan chức thành phố thử ý tưởng trên bản đồ số trước khi thay đổi những con phố thật."}, {"k": "b", "t": "Have you heard about the city's new digital twin project?", "vi": "Bạn đã nghe về dự án bản sao số mới của thành phố chưa?"}, {"k": "c", "t": "Not yet. What makes it so special?", "vi": "Chưa. Điều gì khiến nó đặc biệt vậy?"}],
 "order": "b-c-a",
 "ex": {
  "a": ["**b** mở đầu: Mia hỏi *Have you heard about…?* → giới thiệu đề tài **digital twin project** và chờ người kia trả lời; câu hỏi mở đề tài thường là câu đầu hội thoại.",
        "**c** đáp lại **b**: Ken trả lời *Not yet* (Chưa) – đúng với câu hỏi *Have you heard…?* – rồi hỏi tiếp *What makes it so special?*",
        "**a** đáp lại **c**: mở bằng **Because** (Vì…) để giải thích điều khiến dự án đặc biệt → là câu kết, kết thúc cặp hỏi – đáp."],
  "n": {"A": "c-b-a: **c** (*Not yet…*) đứng đầu nghĩa là trả lời khi chưa có câu hỏi nào; *Not yet* chỉ đúng khi đáp lại *Have you heard…?* ở **b**.",
        "C": "b-a-c: **a** (*Because…*) đặt ngay sau **b** thì *Because* không trả lời câu hỏi nào, vì câu hỏi *What makes it so special?* nằm ở **c**, đứng sau.",
        "D": "a-c-b: **a** bắt đầu bằng *Because* nên không thể là câu đầu (chưa có gì để giải thích), và câu mở đề tài **b** bị đẩy xuống cuối."},
  "t": "Hội thoại: **hỏi → đáp → hỏi tiếp → giải thích (Because…)**."
 }
}
```

**Gói C**

```json
{
 "steps": [
   {"k": "clue", "hl": ["b:Have you heard about"], "bub": "câu hỏi mở đề tài ⇒ MỞ ĐẦU: b", "t": "Mở: câu hỏi giới thiệu đề tài", "b": "**b** là câu hỏi mở đầu *Have you heard about…?* → giới thiệu chủ đề **digital twin project**, nên đặt **đầu tiên**.", "lab": "Mở: b", "ico": "🥇"},
   {"k": "clue", "hl": ["c:Not yet", "c:What makes it so special"], "bub": "Not yet ⇒ ĐÁP lại câu b", "t": "Đáp: c trả lời b rồi hỏi tiếp", "b": "**c** có *Not yet* (chưa) → đúng là câu trả lời cho **b**; sau đó Ken hỏi tiếp *What makes it so special?* nên câu giải thích phải đứng **sau c**.", "lab": "Đáp: c", "ico": "💬"},
   {"k": "clue", "hl": ["a:Because it lets"], "bub": "Because ⇒ GIẢI THÍCH, đứng cuối", "t": "Kết: a giải thích lý do", "b": "**a** bắt đầu bằng **Because** → trả lời câu hỏi *What makes it so special?* của **c** → là câu **cuối**.", "lab": "Kết: a", "ico": "🏁"}
 ],
 "a": "**B. b – c – a**: hỏi → đáp (Not yet) → hỏi tiếp → giải thích (Because).",
 "n": {"A": "c-b-a: c (Not yet…) đứng đầu là trả lời khi chưa có câu hỏi nào.", "C": "b-a-c: a (Because…) đứng trước câu hỏi What makes it so special? của c.", "D": "a-c-b: a bắt đầu bằng Because nên không thể mở đầu; b bị đẩy xuống cuối."},
 "g": {"A": "Sai mở – kết", "C": "Sai thứ tự", "D": "Sai mở – kết"},
 "t": "**Hỏi → đáp → hỏi tiếp → giải thích (Because)**."
}
```

### Mẫu 7 — Closest meaning — đồng nghĩa (Exercise 7)

**Đề:** Planners need to ^^integrate^^ buses, trains, and bike-sharing into one convenient system.

**A.** combine  **B.** separate  **C.** replace  **D.** cancel

**Gói A**

```json
{
 "a": "A",
 "vi": "Các nhà quy hoạch cần kết hợp xe buýt, tàu và xe đạp công cộng thành một hệ thống tiện lợi.",
 "o": [{"v": "kết hợp", "pos": "v"}, {"v": "tách rời", "pos": "v"}, {"v": "thay thế", "pos": "v"}, {"v": "hủy bỏ", "pos": "v"}],
 "w": {"planners": "nhà quy hoạch", "need": "cần", "to": "để; (to + V)", "integrate": "kết hợp; hợp nhất", "buses": "xe buýt", "trains": "tàu hỏa", "and": "và", "bike-sharing": "xe đạp công cộng", "into": "thành; vào trong", "one": "một", "convenient": "tiện lợi", "system": "hệ thống", "combine": "kết hợp", "separate": "tách rời", "replace": "thay thế", "cancel": "hủy bỏ"},
 "p": [["need to integrate", "cần kết hợp", "vp"], ["one convenient system", "một hệ thống tiện lợi", "np"]],
 "target": {"t": "integrate", "pos": "v", "v": "kết hợp; hợp nhất"},
 "ex": {
  "a": ["**integrate** (v) = **kết hợp, hợp nhất** nhiều phần thành một thể thống nhất. Đề yêu cầu từ **ĐỒNG NGHĨA**.",
        "Trong câu: *buses, trains, and bike-sharing into one … system* (nhiều phương tiện → **một** hệ thống) → nghĩa là **gộp lại** → **combine**."],
  "n": {"B": "*separate* (v) tách rời → TRÁI nghĩa với *integrate* (gộp lại), không phải đồng nghĩa.",
        "C": "*replace* (v) thay thế → thay thứ này bằng thứ khác, không phải gộp nhiều thứ thành một hệ thống.",
        "D": "*cancel* (v) hủy bỏ → xóa bỏ, trái với ý xây dựng một hệ thống chung."},
  "t": "**integrate ≈ combine / unite / merge**; trái nghĩa: **separate**."
 }
}
```

**Gói C**

```json
{
 "steps": [
   {"k": "mean", "hl": ["integrate"], "bub": "integrate = kết hợp, hợp nhất", "t": "Từ gạch chân: integrate", "b": "**integrate** (v) = **kết hợp, hợp nhất** nhiều phần thành một. Đề yêu cầu tìm từ **ĐỒNG NGHĨA**."},
   {"k": "clue", "hl": ["into one convenient system"], "bub": "nhiều thứ → MỘT hệ thống ⇒ GỘP", "t": "Ngữ cảnh: gộp thành một hệ thống", "b": "**into one convenient system** (thành một hệ thống tiện lợi) → các phương tiện được **gộp lại**, nên từ đồng nghĩa phải mang nghĩa *gộp/kết hợp*: **combine**."}
 ],
 "a": "**combine** (v) = kết hợp → *integrate ≈ combine*.",
 "n": {"B": "separate (v): tách rời, TRÁI nghĩa với integrate.", "C": "replace (v): thay thế, không phải gộp nhiều thứ làm một.", "D": "cancel (v): hủy bỏ, trái với ý xây dựng hệ thống chung."},
 "g": {"B": "Trái nghĩa", "C": "Sai nghĩa", "D": "Sai nghĩa"},
 "t": "**integrate ≈ combine / unite / merge**."
}
```

### Mẫu 8 — Opposite meaning — trái nghĩa (Exercise 8)

**Đề:** Experts say the plan is ^^feasible^^ for a small city with a limited budget.

**A.** realistic  **B.** unrealistic  **C.** affordable  **D.** simple

**Gói A**

```json
{
 "a": "B",
 "vi": "Các chuyên gia cho rằng kế hoạch này khả thi đối với một thành phố nhỏ có ngân sách hạn chế.",
 "o": [{"v": "thực tế", "pos": "adj"}, {"v": "không thực tế; viển vông", "pos": "adj"}, {"v": "giá phải chăng", "pos": "adj"}, {"v": "đơn giản", "pos": "adj"}],
 "w": {"experts": "chuyên gia", "say": "nói; cho rằng", "the": "(mạo từ xác định)", "plan": "kế hoạch", "is": "thì; là", "feasible": "khả thi", "for": "đối với; cho", "a": "một", "small": "nhỏ", "city": "thành phố", "with": "với; có", "limited": "hạn chế", "budget": "ngân sách", "realistic": "thực tế", "unrealistic": "không thực tế", "affordable": "giá phải chăng", "simple": "đơn giản"},
 "p": [["limited budget", "ngân sách hạn chế", "np"], ["small city", "thành phố nhỏ", "np"]],
 "target": {"t": "feasible", "pos": "adj", "v": "khả thi"},
 "ex": {
  "a": ["**feasible** (adj) = **khả thi, có thể thực hiện được**. Đề yêu cầu từ **TRÁI NGHĨA**.",
        "Cần từ mang nghĩa **không thể thực hiện / viển vông**: **unrealistic** (không thực tế) đối lập trực tiếp với *feasible* trong ngữ cảnh *kế hoạch cho thành phố nhỏ, ngân sách hạn chế*."],
  "n": {"A": "*realistic* (adj) thực tế → ĐỒNG NGHĨA với *feasible*, là phương án bẫy; câu hỏi yêu cầu trái nghĩa.",
        "C": "*affordable* (adj) giá phải chăng → nói về chi phí, không đối lập với “khả thi”.",
        "D": "*simple* (adj) đơn giản → kế hoạch khả thi vẫn có thể phức tạp, nên “đơn giản” không phải trái nghĩa của “khả thi”."},
  "t": "**feasible ≈ realistic / workable**; trái nghĩa: **unrealistic / impractical**."
 }
}
```

**Gói C**

```json
{
 "steps": [
   {"k": "mean", "hl": ["feasible"], "bub": "feasible = khả thi", "t": "Từ gạch chân: feasible", "b": "**feasible** (adj) = **khả thi, làm được**. Đề yêu cầu tìm từ **TRÁI NGHĨA**."},
   {"k": "clue", "hl": ["for a small city with a limited budget"], "bub": "thành phố nhỏ, ngân sách ít ⇒ ngữ cảnh", "t": "Ngữ cảnh: ngân sách hạn chế", "b": "Ngữ cảnh **small city, limited budget** là điều kiện để đánh giá một kế hoạch → từ trái nghĩa cần nói kế hoạch **không thể làm được**: **unrealistic**."}
 ],
 "a": "**unrealistic** (adj) = không thực tế → trái nghĩa với *feasible*.",
 "n": {"A": "realistic (adj): thực tế, ĐỒNG NGHĨA với feasible nên là bẫy.", "C": "affordable (adj): giá phải chăng, nói về chi phí chứ không đối lập với khả thi.", "D": "simple (adj): đơn giản, không phải trái nghĩa của khả thi."},
 "g": {"A": "Đồng nghĩa (bẫy)", "C": "Sai nghĩa", "D": "Sai nghĩa"},
 "t": "**feasible ↔ unrealistic / impractical**; cẩn thận bẫy **realistic**."
}
```

### Mẫu 9 — Đọc hiểu — NOT mentioned (Practice Test 23–40)

**Đoạn 1 (trích):** *Compact cities place homes, shops, schools, and clinics within a short walk of one another. Residents often spend less on transport, breathe cleaner air, and meet neighbours more easily. However, planners warn that crowded districts can push rents up if affordable housing is not protected.*

**Đề:** Which of the following is **NOT** mentioned in paragraph 1 as a benefit of compact cities?

**A.** lower transport costs  **B.** cleaner air  **C.** easier contact with neighbours  **D.** cheaper rents

**Gói A**

```json
{
 "a": "D",
 "vi": "Điều nào sau đây KHÔNG được nhắc đến trong đoạn 1 như một lợi ích của các thành phố nén (compact)?",
 "o": [{"v": "chi phí đi lại thấp hơn", "pos": "np"}, {"v": "không khí sạch hơn", "pos": "np"}, {"v": "dễ tiếp xúc với hàng xóm hơn", "pos": "np"}, {"v": "giá thuê nhà rẻ hơn", "pos": "np"}],
 "w": {"which": "cái nào", "of": "của", "the": "(mạo từ xác định)", "following": "sau đây", "is": "thì; là", "not": "không", "mentioned": "được nhắc đến", "in": "trong", "paragraph": "đoạn văn", "as": "như; với tư cách", "a": "một", "benefit": "lợi ích", "compact": "nén; gọn (đô thị)", "cities": "thành phố", "lower": "thấp hơn", "transport": "giao thông; đi lại", "costs": "chi phí", "cleaner": "sạch hơn", "air": "không khí", "easier": "dễ dàng hơn", "contact": "sự tiếp xúc", "with": "với", "neighbours": "hàng xóm", "cheaper": "rẻ hơn", "rents": "tiền thuê nhà"},
 "p": [["compact cities", "các thành phố nén (gọn)", "np"], ["mentioned in paragraph 1", "được nhắc đến ở đoạn 1", "pp"]],
 "ex": {
  "a": ["Dạng **NOT mentioned**: đối chiếu từng phương án với đoạn 1. Ba phương án A, B, C đều có: «spend less on transport» (chi ít cho đi lại), «breathe cleaner air» (hít không khí sạch hơn), «meet neighbours more easily» (gặp hàng xóm dễ hơn).",
        "Phương án **D (cheaper rents)** không phải lợi ích được nêu; ngược lại, đoạn 1 cảnh báo «crowded districts can push rents up» (khu đông đúc có thể làm giá thuê **tăng**) → D là ý **không được nhắc như lợi ích** → đáp án."],
  "n": {"A": "*lower transport costs* → có trong bài: «spend less on transport» (chi ít hơn cho đi lại) nên là lợi ích được nhắc, không chọn.",
        "B": "*cleaner air* → có trong bài: «breathe cleaner air» nên là lợi ích được nhắc, không chọn.",
        "C": "*easier contact with neighbours* → có trong bài: «meet neighbours more easily» nên là lợi ích được nhắc, không chọn."},
  "t": "Câu **NOT**: gạch bằng chứng cho từng phương án; phương án **không có hoặc trái bài** mới là đáp án."
 }
}
```

**Gói C**

```json
{
 "steps": [
   {"k": "clue", "hl": ["NOT", "mentioned in paragraph 1"], "bub": "NOT mentioned ⇒ tìm ý KHÔNG có", "t": "Dấu hiệu: dạng câu NOT", "b": "Đề hỏi ý **KHÔNG được nhắc đến** trong **đoạn 1** → phải đối chiếu **từng** phương án với bài; ba phương án có trong bài, một phương án thì không."},
   {"k": "mean", "hl": ["a benefit of compact cities"], "bub": "lợi ích ⇒ đối chiếu 3 ý trong bài", "t": "Căn cứ: các lợi ích đoạn 1 nêu", "b": "Đoạn 1 nêu ba lợi ích: «spend less on transport» (chi phí đi lại), «breathe cleaner air» (không khí), «meet neighbours more easily» (gặp hàng xóm) → **A, B, C** đều có."},
   {"k": "mean", "hl": [], "bub": "", "t": "Bẫy: giá thuê nhà", "b": "Phương án **D** chỉ trái ngược: đoạn 1 cảnh báo «push rents up» (làm giá thuê **tăng**), không hề coi *cheaper rents* là lợi ích → **D** là ý không được nhắc."}
 ],
 "a": "**D. cheaper rents** → đoạn 1 chỉ cảnh báo giá thuê có thể **tăng**, không coi là lợi ích.",
 "n": {"A": "lower transport costs: có trong bài («spend less on transport») nên không phải đáp án.", "B": "cleaner air: có trong bài («breathe cleaner air») nên không phải đáp án.", "C": "easier contact with neighbours: có trong bài («meet neighbours more easily») nên không phải đáp án."},
 "g": {"A": "Có trong bài", "B": "Có trong bài", "C": "Có trong bài"},
 "t": "**NOT**: loại 3 ý có trong bài, chọn ý **không có / trái bài**."
}
```

### Mẫu 10 — Đọc hiểu — tham chiếu đại từ

**Đoạn 2 (trích):** *Local councils have built several new cycle lanes. They hope these routes will attract students, who often find traffic too dangerous.*

**Đề:** The word “**They**” in paragraph 2 refers to ______.

**A.** cycle lanes  **B.** local councils  **C.** students  **D.** routes

**Gói A**

```json
{
 "a": "B",
 "vi": "Từ “They” trong đoạn 2 chỉ ______.",
 "o": [{"v": "các làn đường dành cho xe đạp", "pos": "np"}, {"v": "các hội đồng địa phương", "pos": "np"}, {"v": "học sinh", "pos": "n"}, {"v": "các tuyến đường", "pos": "n"}],
 "w": {"the": "(mạo từ xác định)", "word": "từ", "they": "họ; chúng", "in": "trong", "paragraph": "đoạn văn", "refers": "chỉ; ám chỉ", "to": "đến", "cycle": "xe đạp", "lanes": "làn đường", "local": "địa phương", "councils": "hội đồng", "students": "học sinh", "routes": "tuyến đường"},
 "p": [["refers to", "chỉ; ám chỉ", "vp"]],
 "ex": {
  "a": ["Đoạn 2: «Local councils have built several new cycle lanes. **They** hope these routes will attract students…» → **They** đứng đầu câu thứ hai, là đại từ **số nhiều** thay cho chủ ngữ của câu trước: **Local councils**.",
        "Kiểm tra bằng nghĩa: chủ thể của *hope* (hy vọng) phải là **người hoặc tổ chức**; thay vào: «Local councils hope these routes will attract students» → hợp lý."],
  "n": {"A": "*cycle lanes* (np) làn xe đạp → là tân ngữ của câu 1; là vật nên không thể *hope* (hy vọng).",
        "C": "*students* (n) học sinh → xuất hiện sau, là tân ngữ của *attract* chứ không phải chủ ngữ của *hope*.",
        "D": "*routes* (n) tuyến đường → *these routes* là tân ngữ của *hope*; vật không thể tự “hy vọng”."},
  "t": "Đại từ → danh từ **gần nhất**, **cùng số**, và **hợp vai** (chủ thể) về nghĩa."
 }
}
```

**Gói C**

```json
{
 "steps": [
   {"k": "clue", "hl": ["They"], "bub": "They ⇒ thay cho DANH TỪ SỐ NHIỀU", "t": "Dấu hiệu: đại từ “They”", "b": "**They** là đại từ số nhiều làm chủ ngữ → thay cho một cụm danh từ số nhiều đã nhắc ở câu trước."},
   {"k": "clue", "hl": ["paragraph 2"], "bub": "quay lại ĐOẠN 2, câu liền trước", "t": "Tìm trong đoạn 2", "b": "Câu liền trước **They**: «Local councils have built several new cycle lanes» → hai ứng viên số nhiều: **Local councils** và **cycle lanes**."},
   {"k": "mean", "hl": [], "bub": "", "t": "Thử thay vào: hợp nghĩa", "b": "«**Local councils** hope…» (các hội đồng hy vọng…) hợp lý, còn «cycle lanes hope…» vô lý vì **vật không thể hy vọng** → **They = local councils**."}
 ],
 "a": "**B. local councils** → *They hope these routes will attract students*.",
 "n": {"A": "cycle lanes: là tân ngữ ở câu trước, vật không thể hy vọng.", "C": "students: xuất hiện sau, không phải chủ ngữ của hope.", "D": "routes: là tân ngữ của hope, không thể là người hy vọng."},
 "g": {"A": "Sai quy chiếu", "C": "Sai quy chiếu", "D": "Sai quy chiếu"},
 "t": "Đại từ → danh từ **gần nhất, cùng số, hợp vai chủ ngữ**."
}
```

### Mẫu 11 — Đọc hiểu — chèn câu [I]–[IV]

**Đoạn văn:** *[I] Many cities are testing driverless buses. [II] These buses follow fixed routes between stations. [III] Supporters say they could reduce accidents caused by tired drivers. [IV]*

**Đề:** Where in the passage does the following sentence best fit? *However, critics worry that they may leave bus drivers without work.*

**A.** [I]  **B.** [II]  **C.** [III]  **D.** [IV]

**Gói A**

```json
{
 "a": "D",
 "vi": "Câu sau phù hợp nhất ở vị trí nào trong bài? “Tuy nhiên, các nhà phê bình lo ngại rằng chúng có thể khiến tài xế xe buýt mất việc.”",
 "o": [{"v": "vị trí thứ nhất", "pos": ""}, {"v": "vị trí thứ hai", "pos": ""}, {"v": "vị trí thứ ba", "pos": ""}, {"v": "vị trí thứ tư", "pos": ""}],
 "w": {"where": "ở đâu", "in": "trong", "the": "(mạo từ xác định)", "passage": "bài; đoạn văn", "does": "(trợ động từ)", "following": "sau đây", "sentence": "câu", "best": "nhất; tốt nhất", "fit": "phù hợp", "however": "tuy nhiên", "critics": "nhà phê bình", "worry": "lo ngại", "that": "rằng", "they": "chúng", "may": "có thể", "leave": "để lại; khiến cho", "bus": "xe buýt", "drivers": "tài xế", "without": "không có", "work": "việc làm", "i": "vị trí thứ nhất", "ii": "vị trí thứ hai", "iii": "vị trí thứ ba", "iv": "vị trí thứ tư"},
 "p": [["critics worry", "các nhà phê bình lo ngại", "vp"], ["without work", "không có việc làm", "pp"]],
 "ex": {
  "a": ["Câu cần chèn mở bằng **However** (tuy nhiên) → phải đứng **sau một ý tích cực** để tạo đối lập; và **they** phải thay cho danh từ số nhiều đã nhắc ngay trước (**driverless buses**).",
        "Câu ngay trước [IV] là «**Supporters say** they could reduce accidents…» (người ủng hộ nói giảm tai nạn) → câu chèn đưa ra ý ngược lại «**critics worry**…» (người phê bình lo mất việc) → cặp **ủng hộ ↔ phê bình** → vị trí **[IV]**."],
  "n": {"A": "[I] → đầu đoạn: chưa có ý nào để *However* đối lập, và *they* chưa có danh từ số nhiều để thay thế (chưa nhắc *driverless buses*).",
        "B": "[II] → ngay sau câu giới thiệu: *However* không có ý tích cực rõ ràng để đối lập, và còn chen vào giữa câu 1 và câu *These buses follow…* làm mất liên kết của *These*.",
        "C": "[III] → đứng trước câu «Supporters say…»: phê bình xuất hiện trước khi có ý ủng hộ nên *However* đối lập vô lý và đảo trật tự lập luận."},
  "t": "Chèn câu: **However / they** → tìm ý **tích cực** vừa nêu ở câu trước và danh từ số nhiều để thay."
 }
}
```

**Gói C**

```json
{
 "steps": [
   {"k": "clue", "hl": ["However,"], "bub": "However ⇒ ĐỐI LẬP với ý trước", "t": "Dấu hiệu: từ nối “However”", "b": "**However** chỉ sự đối lập → câu này phải đứng **ngay sau một ý tích cực/ủng hộ**; ý đối lập đó là điều sẽ nhắc ở vị trí đúng."},
   {"k": "clue", "hl": ["they"], "bub": "they ⇒ thay DANH TỪ SỐ NHIỀU", "t": "Dấu hiệu: đại từ “they”", "b": "**they** phải thay cho danh từ số nhiều đã nhắc **ngay trước** → cần vị trí sau khi đã nói về **driverless buses**, tức không thể là [I]."},
   {"k": "mean", "hl": ["critics worry", "leave bus drivers without work"], "bub": "phê bình lo mất việc ⇒ ngược ỦNG HỘ", "t": "Dấu hiệu về nghĩa: ủng hộ ↔ phê bình", "b": "Câu chèn nêu **lo ngại mất việc**; bài vừa nêu «**Supporters say** they could reduce accidents» (giảm tai nạn) → hai quan điểm đối lập → câu chèn đặt **sau** câu của người ủng hộ, tức **[IV]**."}
 ],
 "a": "**D. [IV]** → sau «Supporters say…», câu *However, critics worry…* tạo cặp ủng hộ ↔ phê bình.",
 "n": {"A": "[I]: đầu đoạn, chưa có ý để However đối lập và chưa có danh từ để they thay.", "B": "[II]: không có ý tích cực để However đối lập, lại làm đứt liên kết của These buses.", "C": "[III]: đứng trước câu Supporters say…, làm đảo trật tự ủng hộ – phê bình."},
 "g": {"A": "Đứt mạch", "B": "Đứt mạch", "C": "Đứt mạch"},
 "t": "**However + they** ⇒ ngay sau ý tích cực có danh từ số nhiều."
}
```

---

## 8. SCRIPT KIỂM TRA (chạy được thì BẮT BUỘC chạy trước khi nộp)

Lưu thành `kiem_tra.py`. Gói A: `python3 kiem_tra.py A du_lieu_A.json [--q de.json]`. Gói C: `python3 kiem_tra.py C du_lieu_C.json --a du_lieu_A.json [--q de.json]`. `de.json` (tùy chọn) có dạng `{"1":{"q":"câu hoặc câu hỏi","o":["đáp án A","B","C","D"]}}`: có nó, script kiểm thêm **thiếu nghĩa từ** và **cụm `hl` có nguyên văn trong câu**. Không chạy được code (chỉ có chat) → tự rà theo mục 9.

```python
#!/usr/bin/env python3
# Dùng: python3 kiem_tra.py A du_lieu_A.json [--q de.json]
#       python3 kiem_tra.py C du_lieu_C.json --a du_lieu_A.json [--q de.json]
# de.json (tùy chọn): {"1":{"q":"câu hỏi/câu có chỗ trống","o":["đáp án A","B","C","D"]}, ...}
import json, re, sys
CODES = set("n npl adj adv v vs v23 v3 ving inf prep part phv vp np adjp advp clause conj modal det pron num art".split())
PHR = set("np vp phv pp adjp advp clause".split())
VI = re.compile(r'[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]', re.I)
nz = lambda s: str(s).replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').lower()
words = lambda s: set(w.strip("'-") for w in re.findall(r"[a-z][a-z'\-]*", nz(re.sub(r'\*\*|\^\^|_{2,}', ' ', str(s)))) if w.strip("'-"))
def load(p): return json.load(open(p, encoding='utf-8'))
def arg(n):
    return sys.argv[sys.argv.index(n) + 1] if n in sys.argv else None
mode, J = sys.argv[1], load(sys.argv[2])
Q = load(arg('--q')) if arg('--q') else {}
errs, warns = [], []
E = lambda k, m: errs.append('Câu %s: %s' % (k, m))
W = lambda k, m: warns.append('Câu %s: %s' % (k, m))
def ans_of(A, k):
    return str((A.get(k) or {}).get('a', '')).strip().upper()[:1]
if mode == 'A':
    for k, x in sorted(J.items(), key=lambda t: int(t[0])):
        a = str(x.get('a', '')).strip().upper()[:1]
        if a not in 'ABCD' or not a: E(k, 'thiếu/sai "a"'); a = ''
        o = x.get('o') or []; seq = bool(x.get('s'))
        if len(o) != 4: E(k, '"o" phải đủ 4 phần tử')
        for i, y in enumerate(o):
            v, pos = str(y.get('v', '')).strip(), str(y.get('pos', '')).strip()
            if not seq and not VI.search(v) and pos != '': E(k, 'đáp án %s thiếu nghĩa tiếng Việt' % 'ABCD'[i])
            if pos and pos not in CODES | {'seq'}: E(k, 'đáp án %s: mã loại "%s" không hợp lệ' % ('ABCD'[i], pos))
        if not VI.search(str(x.get('vi', ''))): E(k, '"vi" thiếu hoặc không phải tiếng Việt')
        q = re.sub(r'\*\*|\^\^', '', str(x.get('q') or (Q.get(k) or {}).get('q') or ''))
        if not q and not seq: E(k, 'không có chữ của câu (câu nằm trong đoạn văn cần "q")')
        w = {nz(a_): b for a_, b in (x.get('w') or {}).items()}
        if not seq:
            if not w: E(k, '"w" rỗng')
            need = words(q)
            for t in (Q.get(k) or {}).get('o', []): need |= words(t)
            miss = [t for t in need if t not in w]
            if miss: (E if len(miss) > max(2, .12 * len(need)) else W)(k, 'thiếu nghĩa từ: ' + ', '.join(sorted(miss)[:15]))
        for p in x.get('p') or []:
            if not (isinstance(p, list) and len(p) == 3 and p[2] in PHR): E(k, 'cụm sai khuôn: %s' % p)
            elif q and nz(p[0]) not in nz(q) and not seq: W(k, 'cụm "%s" không nằm nguyên văn trong câu' % p[0])
        ex = x.get('ex') or {}
        if not ex.get('a'): E(k, 'thiếu ex.a')
        ea = ex.get('a') if isinstance(ex.get('a'), list) else [ex.get('a', '')]
        if not seq and len(ea) < 2: W(k, 'ex.a nên có ≥ 2 ý (dấu hiệu ngữ pháp + ngữ cảnh/nghĩa)')
        if any(len(str(z)) < 40 for z in ea): W(k, 'có ý trong ex.a quá ngắn (< 40 ký tự): hãy nêu rõ vì sao')
        if '**' not in ' '.join(map(str, ea)): W(k, 'ex.a chưa in đậm từ khóa (**…**)')
        for c_, v_ in (w or {}).items():
            if len(str(v_).split()) > 9: W(k, 'nghĩa của "%s" quá dài (> 9 từ)' % c_)
        n = ex.get('n') or {}
        want = set('ABCD') - {a}
        if {c.upper() for c in n} != want: E(k, 'ex.n phải có đúng 3 chữ cái sai %s' % sorted(want))
        for c, v in n.items():
            if len(str(v)) < 25: E(k, 'lý do loại %s quá ngắn/chung chung (< 25 ký tự): nêu từ loại + nghĩa + lỗi cụ thể' % c)
        if not str(ex.get('t', '')).strip(): E(k, 'thiếu ex.t (ghi nhớ)')
        elif '**' not in str(ex['t']): W(k, 'ex.t chưa in đậm quy tắc/cụm chính')
        if seq:
            s = x['s']
            if len(s) < 3 or any(len(str(t.get('k', ''))) != 1 or not VI.search(str(t.get('vi', ''))) for t in s): E(k, '"s" thiếu chữ cái/nghĩa')
            od = str(x.get('order', '')).lower()
            if a and len(o) == 4 and str(o[ord(a) - 65].get('t', od)).lower() not in ('', od) : W(k, 'kiểm "order" với đáp án %s' % a)
            if not re.fullmatch(r'[a-e](-[a-e])+', od): E(k, '"order" sai khuôn b-c-a')
        if x.get('target') is not None and not (x['target'].get('t') and VI.search(str(x['target'].get('v', '')))): E(k, 'target thiếu t/v')
else:
    A = load(arg('--a')) if arg('--a') else {}
    for k, x in sorted(J.items(), key=lambda t: int(t[0])):
        st = x.get('steps') or []
        if not 2 <= len(st) <= 4: E(k, 'steps phải 2–4 bước (đang %d)' % len(st))
        syn = bool(st) and st[0].get('k') == 'mean' and 'gạch chân' in str(st[0].get('t', '')).lower()
        if len(st) < 3 and not syn: W(k, 'nên có 3–4 bước (chỉ đồng/trái nghĩa mới 2 bước)')
        q = re.sub(r'\*\*|\^\^', '', str((A.get(k) or {}).get('q') or (Q.get(k) or {}).get('q') or ''))
        hl_all = 0
        for i, s in enumerate(st, 1):
            if s.get('k') not in ('clue', 'form', 'mean'): E(k, 'bước %d: k phải clue|form|mean' % i)
            if len(str(s.get('bub', ''))) > 45: W(k, 'bước %d: bub > 45 ký tự' % i)
            if len(str(s.get('t', ''))) > 40: W(k, 'bước %d: t > 40 ký tự' % i)
            if len(str(s.get('b', ''))) < 10 or not VI.search(str(s.get('b', ''))): E(k, 'bước %d: "b" thiếu/không phải tiếng Việt' % i)
            elif len(str(s['b'])) < 45: W(k, 'bước %d: giải thích quá ngắn, hãy nêu rõ VÌ SAO' % i)
            if '**' not in str(s.get('b', '')): W(k, 'bước %d: chưa in đậm thuật ngữ' % i)
            for h in s.get('hl') or []:
                hl_all += 1
                if h == '_': continue
                ph = h.split(':', 1)[1] if re.match(r'^[a-e]:', h) else h
                if q and nz(ph) not in nz(q) and not re.match(r'^[a-e]:', h): E(k, 'bước %d: cụm "%s" không có nguyên văn trong câu' % (i, h))
        if st and not hl_all: E(k, 'không bước nào có cụm để bôi sáng')
        if len(str(x.get('a', ''))) < 8: E(k, 'thiếu "a"')
        for c_, v_ in (x.get('n') or {}).items():
            if len(str(v_)) < 25: E(k, 'lý do loại %s quá ngắn/chung chung' % c_)
        a = ans_of(A, k)
        want = set('ABCD') - {a} if a else None
        n = x.get('n') or {}
        if want and {c.upper() for c in n} != want: E(k, '"n" phải có đúng 3 chữ cái sai %s' % sorted(want))
        elif not want and len(n) != 3: E(k, '"n" phải có đúng 3 mục')
        if not str(x.get('t', '')).strip(): W(k, 'thiếu "t" (ghi nhớ)')
print('Số câu:', len(J), '| lỗi:', len(errs), '| cảnh báo:', len(warns))
for m in errs: print('  ✗', m)
for m in warns: print('  ⚠', m)
sys.exit(1 if errs else 0)
```

Mã trả về `0` = không lỗi; ✗ = **phải sửa**; ⚠ = **cũng phải sửa** (cảnh báo chất lượng: lời giải ngắn, thiếu in đậm, thiếu bước, nghĩa quá dài…), chỉ bỏ qua khi có lý do chính đáng ghi trong báo cáo.

---

## 8B. BẢN ĐỌC DUYỆT `.docx` (bắt buộc, để người dùng kiểm trước khi nạp)

**Nguyên tắc:** docx **sinh từ chính JSON** gói A/B/C bằng script, **không viết tay lại** — để cái người dùng đọc đúng là cái sẽ vào web. Mỗi câu trong docx có:
1. Thanh đáp án (nền xanh nhạt) → đề → 4 phương án (đáp án đúng tô xanh đậm, kèm nghĩa).
2. **Lời giải chữ:** Dịch · Nghĩa từ · Cụm · *Vì sao chọn* · *Vì sao loại* · *Ghi nhớ*.
3. **Lời giải trực quan:** câu được **tô vàng các cụm bôi sáng**, rồi từng bước (loại 🔎/🧩/💬, tiêu đề, cụm bôi sáng, nhãn nổi, giải thích), rồi ✅ đáp án, ❌ từng đáp án sai kèm nhãn lỗi, 💡 ghi nhớ. Câu chưa có trực quan hiện dòng đỏ "(chưa có lời giải trực quan…)" để người dùng thấy ngay chỗ thiếu.
4. Có gói B: đầu phần hiện **đoạn văn dùng chung** (từng câu Anh → Việt + dịch cả đoạn).

Cách làm:
- Chuẩn bị `de.json` (chép nguyên văn đề: `{"1":{"q":"…","o":["A…","B…","C…","D…"]}}`; câu điền trong đoạn văn có thể bỏ `q`, script lấy `q` ở gói A).
- Chạy mỗi phần một lần: `python3 tao_docx.py Unit3_doc_duyet.docx "UNIT 3: Cities of the future" --phan "Exercise 1: WORD FORM" --de de_e1.json --A A_e1.json --C C_e1.json --mau 1` (phần sau thêm `--noi` để nối vào cùng file; phần có đoạn văn thêm `--B B.json --sid u3e6`).
- **Không chạy được code (chỉ có khung chat):** xuất **Markdown** theo đúng thứ tự khối ở trên (người dùng sẽ chuyển sang Word) và nói rõ là chưa phải docx.
- **Bảng màu** (`--mau`): 1 Navy cổ điển (nghiêm túc, in đen trắng vẫn rõ) · 2 Teal biển (dịu mắt) · 3 Tím lavender (nổi bật) · 4 Nâu cà phê (ấm, hợp in giấy) · 5 Than xám (tối giản, tiết kiệm mực) · 6 Xanh dương tươi (hợp đọc điện thoại). Người dùng chọn số; **không nói thì dùng 1 và hỏi lại ở cuối**. Chỉ dùng **một** bảng màu trong cả file. Mỗi bước trực quan tô nền theo loại (🔎 xanh nhạt · 🧩 xanh lá nhạt · 💬 vàng nhạt); ô vàng = ghi nhớ, ô cam = chưa có trực quan.
- Cần `pip install python-docx`. Sau khi tạo, mở lại file kiểm tra: đủ số câu, không lỗi dấu tiếng Việt, câu nào cũng có cả hai lời giải.

```python
#!/usr/bin/env python3
# Tạo .docx ĐỂ NGƯỜI ĐỌC DUYỆT từ chính JSON gói A/B/C (một nguồn dữ liệu). Cần: pip install python-docx
# Dùng: python3 tao_docx.py ra.docx "UNIT 3: Cities of the future" --phan "Exercise 1: WORD FORM" \
#        --de de.json --A A.json [--C C.json] [--B B.json --sid u3e6] [--mau 1..6] [--noi]
# de.json: {"1":{"q":"câu / câu hỏi (có ______)","o":["A…","B…","C…","D…"]}, ...}   --noi: nối vào file đã có (phần tiếp theo)
# --mau: 1 Navy cổ điển · 2 Teal biển · 3 Tím lavender · 4 Nâu cà phê · 5 Than xám · 6 Xanh dương tươi (mặc định 1)
import json, re, sys, os
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_COLOR_INDEX
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
g = lambda n: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else None
PAL = {  # primary muted ink green red amber amberBg orange orangeBg headBg tipBg line alt
 '1': 'a6D 1F3A68 5B6B8C 333333 0B7A3E B3261E 8A5A00 FFF6D6 A14A00 FDE8D8 E6EEF9 EAF4EC D5DDE8 F4F7FB',
 '2': 'a 0F5C5C 4E7373 2B3A3A 1B7F4B C0392B 7A5B00 FFF3CC A0522D FCE5D8 DDF1F0 E6F4EA CFE3E2 F2F9F8',
 '3': 'a 4B2E83 6E6591 2F2A3A 1E7B4F B02A4B 8A5A00 FFF5D6 A14A00 FDE7DC EAE4F6 E8F3EC DDD6EE F7F4FC',
 '4': 'a 5C3D2E 8A7060 3A322D 2F7D4A C0392B 7A5200 FFF1CC A04A00 FBE5D3 F3E9E0 E9F3E6 E3D5C8 FAF5F0',
 '5': 'a 263238 607D8B 2E2E2E 2E7D32 C62828 8D6E00 FFF8DC B45309 FFEBDD ECEFF1 E8F5E9 CFD8DC F7F9FA',
 '6': 'a 0B5CAD 5A7FA6 22303F 12805C D13438 8A5A00 FFF4CE B45F06 FDE9D9 DCEBFA E3F5EC CCDDEF F2F8FE'}
K = 'primary muted ink green red amber amberBg orange orangeBg headBg tipBg line alt'.split()
P = dict(zip(K, PAL.get(g('--mau') or '1', PAL['1']).split()[1:]))
def rgb(h): return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
out, title = sys.argv[1], sys.argv[2]
De, A = json.load(open(g('--de'), encoding='utf-8')), json.load(open(g('--A'), encoding='utf-8'))
C = json.load(open(g('--C'), encoding='utf-8')) if g('--C') else {}
new = not ('--noi' in sys.argv and os.path.exists(out))
doc = Document() if new else Document(out)
def border(p, side, color, sz=24, space=6):
    pr = p._p.get_or_add_pPr(); b = pr.find(qn('w:pBdr'))
    if b is None: b = OxmlElement('w:pBdr'); pr.append(b)
    e = OxmlElement('w:' + side); e.set(qn('w:val'), 'single'); e.set(qn('w:sz'), str(sz)); e.set(qn('w:space'), str(space)); e.set(qn('w:color'), color); b.append(e)
def shade(p, fill):
    pr = p._p.get_or_add_pPr(); sh = OxmlElement('w:shd'); sh.set(qn('w:val'), 'clear'); sh.set(qn('w:color'), 'auto'); sh.set(qn('w:fill'), fill); pr.append(sh)
def rich(p, text, color=None, hl=(), size=None):
    for part in re.split(r'(\*\*.+?\*\*|\*[^*\s][^*]*?\*)', str(text)):
        if not part: continue
        b = part.startswith('**') and part.endswith('**') and len(part) > 4
        i = (not b) and part.startswith('*') and part.endswith('*') and len(part) > 2
        t = part[2:-2] if b else part[1:-1] if i else part
        subs = re.split('(' + '|'.join(re.escape(h) for h in sorted(hl, key=len, reverse=True)) + ')', t, flags=re.I) if hl else [t]
        for s in subs:
            if not s: continue
            r = p.add_run(s); r.bold = b; r.italic = i
            if color: r.font.color.rgb = rgb(color)
            if size: r.font.size = Pt(size)
            if hl and s.lower() in [h.lower() for h in hl]: r.font.highlight_color = WD_COLOR_INDEX.YELLOW; r.bold = True
def para(text='', color=None, ind=0, bold=False, fill=None, hl=(), size=None, left=None, before=0, after=3, keep=False):
    p = doc.add_paragraph(); f = p.paragraph_format; f.left_indent = Cm(ind); f.space_after = Pt(after); f.space_before = Pt(before); f.keep_with_next = keep
    if fill: shade(p, fill)
    if left: border(p, 'left', left)
    rich(p, text, color or P['ink'], hl, size)
    if bold:
        for r in p.runs: r.bold = True
    return p
if new:
    for s in doc.sections:
        s.left_margin = s.right_margin = s.top_margin = s.bottom_margin = Cm(1.8)
        fp = s.footer.paragraphs[0]; fp.alignment = 1; r = fp.add_run(title + '   |   Trang '); r.font.size = Pt(8); r.font.color.rgb = rgb(P['muted'])
        for tag, txt in (('begin', None), (None, 'PAGE'), ('end', None)):
            run = fp.add_run(); run.font.size = Pt(8); run.font.color.rgb = rgb(P['muted'])
            if tag: e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), tag)
            else: e = OxmlElement('w:instrText'); e.text = txt
            run._r.append(e)
    st = doc.styles['Normal']; st.font.name = 'Arial'; st.font.size = Pt(11); st.element.rPr.rFonts.set(qn('w:eastAsia'), 'Arial')
    for nm in ('Heading 1', 'Heading 2'):
        h = doc.styles[nm]; h.font.name = 'Arial'; h.font.bold = True; h.font.color.rgb = rgb(P['primary']); h.font.size = Pt(14 if nm == 'Heading 1' else 12)
    p = para(title, P['primary'], bold=True, size=20); border(p, 'bottom', P['primary'], 12, 4)
    para('Bản đọc duyệt: lời giải chữ + lời giải trực quan (sinh tự động từ đúng JSON sẽ nạp vào web). Ô vàng = ghi nhớ · ô cam = lưu ý · tô vàng trong câu = cụm được bôi sáng.', P['muted'], size=9.5, after=8)
doc.add_heading(g('--phan') or 'Phần', level=1)
L = 'ABCD'; KIND = {'clue': ('🔎 Dấu hiệu', 'headBg'), 'form': ('🧩 Từ loại / cấu trúc', 'tipBg'), 'mean': ('💬 Ngữ nghĩa', 'amberBg')}
if g('--B') and g('--sid'):
    for gk, pv in sorted(json.load(open(g('--B'), encoding='utf-8')).get(g('--sid'), {}).items(), key=lambda t: int(t[0])):
        para('ĐOẠN VĂN DÙNG CHUNG (từ câu %s)' % gk, P['primary'], bold=True, fill=P['headBg'], left=P['primary'], before=6)
        for b in pv.get('psent', []):
            if b.get('k') == 'p':
                for z in b.get('s', []): para(z.get('en', '')); para('→ ' + str(z.get('vi', '')), P['muted'], ind=.5)
            else: para(b.get('en', ''), bold=True); para('→ ' + str(b.get('vi', '')), P['muted'], ind=.5)
        para('Dịch cả đoạn: ' + str((pv.get('pvi') or {}).get('text_vi', '')).replace('\n', ' '), P['muted'], size=9.5, fill=P['alt'])
for k in sorted(A, key=int):
    x, q = A[k], De.get(k, {}); a = str(x.get('a', '?')).upper()[:1]; opts = q.get('o') or []
    ans = opts[L.index(a)] if a in L and len(opts) == 4 else ''
    bar = para('', fill=P['headBg'], left=P['primary'], ind=.2, before=10, after=4, keep=True)
    r = bar.add_run('Câu %s' % k); r.bold = True; r.font.color.rgb = rgb(P['primary'])
    r = bar.add_run('     Đáp án: '); r.font.color.rgb = rgb(P['muted'])
    r = bar.add_run('%s. %s' % (a, ans)); r.bold = True; r.font.color.rgb = rgb(P['green'])
    qt = q.get('q') or x.get('q') or ''
    if qt: para(re.sub(r'\s*\n\s*', ' ', qt), ind=.4, keep=True)
    ov = x.get('o') or []
    for i, o in enumerate(opts):
        v = ov[i].get('v', '') if i < len(ov) else ''
        para('%s. %s%s' % (L[i], o, ('   — ' + v) if v else ''), P['green'] if L[i] == a else None, ind=.9, bold=(L[i] == a), after=1)
    para('Dịch: ' + str(x.get('vi', '')), P['muted'], ind=.4, before=4)
    if x.get('w'): para('Nghĩa từ: ' + '; '.join('%s = %s' % kv for kv in x['w'].items()), P['muted'], ind=.4, size=9)
    if x.get('p'): para('Cụm: ' + '; '.join('%s = %s [%s]' % tuple(z) for z in x['p']), P['muted'], ind=.4, size=9)
    ex = x.get('ex') or {}; ea = ex.get('a') if isinstance(ex.get('a'), list) else [ex.get('a', '')]
    para('LỜI GIẢI CHỮ', P['primary'], bold=True, before=6, size=10, keep=True)
    para('Vì sao chọn', P['green'], bold=True, ind=.3, keep=True, after=1)
    for t in ea: para('•  ' + str(t), ind=.7, after=2)
    para('Vì sao loại', P['red'], bold=True, ind=.3, keep=True, after=1)
    for c in sorted(ex.get('n') or {}): para('•  **%s.** %s' % (c, ex['n'][c]), ind=.7, after=2)
    para('**Ghi nhớ:** ' + str(ex.get('t', '')), P['amber'], ind=.3, fill=P['amberBg'], before=3)
    v = C.get(k)
    if v:
        para('LỜI GIẢI TRỰC QUAN' + ('   ·   cần: %s' % v['need'] if v.get('need') else ''), P['primary'], bold=True, before=8, size=10, keep=True)
        allhl = [h.split(':', 1)[-1] for s in v.get('steps', []) for h in (s.get('hl') or []) if h != '_']
        if qt: para(re.sub(r'\s*\n\s*', ' ', qt), ind=.4, hl=allhl, fill=P['alt'])
        for n, s in enumerate(v.get('steps', []), 1):
            tag, fk = KIND.get(s.get('k'), (s.get('k'), 'alt'))
            para('Bước %d  ·  %s  ·  %s' % (n, tag, s.get('t', '')), P['primary'], ind=.4, bold=True, fill=P[fk], left=P['primary'], keep=True, after=1)
            para('Bôi sáng: **' + (' | '.join(s.get('hl') or []) or '(không)') + '**      Nhãn nổi: **' + str(s.get('bub', '')) + '**', P['muted'], ind=.8, size=9.5, after=1)
            para(str(s.get('b', '')), ind=.8)
        para('✅  ' + str(v.get('a', '')), P['green'], ind=.4, fill=P['tipBg'], left=P['green'], before=2)
        for c in sorted(v.get('n') or {}): para('❌  **%s.** %s%s' % (c, v['n'][c], ('   [' + v['g'][c] + ']') if (v.get('g') or {}).get(c) else ''), P['red'], ind=.4, after=1)
        if v.get('t'): para('💡  ' + str(v['t']), P['amber'], ind=.4, fill=P['amberBg'], before=2)
    else: para('⚠ Chưa có lời giải trực quan cho câu này.', P['orange'], ind=.4, fill=P['orangeBg'], before=6)
    p = para('', after=4); border(p, 'bottom', P['line'], 4, 1)
doc.save(out); print('Đã tạo', out, '-', len(A), 'câu, bảng màu', g('--mau') or '1')
```

Người dùng duyệt xong: nếu cần sửa, người dùng ghi "Câu n phần X: …"; AI **sửa JSON**, chạy lại script kiểm tra (mục 8) và tạo lại docx; **không sửa riêng docx**.

---

## 9. DANH MỤC TỰ RÀ (đọc lại từng gói trước khi nộp)

**Gói A**
- [ ] Số câu từng phần đủ như mục 2; khóa là số câu thật; JSON hợp lệ (không dấu phẩy thừa, không `//`).
- [ ] `a` ∈ A–D, trùng đáp án chính thức nếu có; `vi` đã điền đáp án; `o` đủ 4, mỗi cái có `v` và `pos` hợp lệ.
- [ ] `w` phủ **mọi** từ của câu và 4 đáp án; `p` nguyên văn trong câu.
- [ ] `ex.a` ≥ 1 ý; `ex.n` đúng 3 chữ cái sai, mỗi lý do cụ thể; `ex.t` một dòng.
- [ ] Câu có chỗ trống trong đoạn văn: có `q`. Syn/ant: có `target`. Sắp xếp: có `s`, `order` trùng đáp án, `pre`/`post` nếu là thư.
- [ ] Câu mơ hồ: `ex.t` có **Độ chắc chắn**.

**Gói B**
- [ ] Đủ mọi đoạn; mọi câu trong đoạn có `vi`; `pvi.text_vi` đã điền đáp án; `pwd` phủ mọi từ.

**Docx duyệt**
- [ ] Tạo từ JSON bằng script; đủ số câu từng phần; mỗi câu có cả lời giải chữ và lời giải trực quan; đã gửi người dùng và **chờ duyệt**.

**Chất lượng (7B)**
- [ ] `ex.a` 2–3 ý có dấu hiệu cụ thể; `ex.n` 3 lý do có từ loại + nghĩa + lỗi; không câu thừa; đã tự phản biện (7B.5).
- [ ] Script mục 8: 0 lỗi **và** 0 cảnh báo.

**Gói C**
- [ ] **Đủ mọi câu** (không chỉ vài câu mẫu).
- [ ] 2–4 bước; `hl` chép đúng nguyên văn; chỗ trống là `"_"`; `bub` ≤ 45, `t` ≤ 40.
- [ ] `n` đúng 3 đáp án sai; đáp án đúng khớp gói A; đọc hiểu có bằng chứng trong `b`.
- [ ] Sắp xếp: `hl` dạng `x:cụm`, có `lab`/`ico`. Đồng/trái nghĩa: bước 1 theo khuôn bắt buộc.

---

## 10. BÁO CÁO CUỐI (ngắn)

```
UNIT N — KẾT QUẢ
Chuỗi đáp án:  uNe1: …  uNe2: …  uNe3: …  uNe4: …  uNe5: …  uNe6: …  uNe7: …  uNe8: …  uNpt: …
Số câu:        10 / 10 / 15 / 30 / 10 / 12 / 5 / 5 / 40  (khớp web: có/không)
Gói A: xong …/… câu · Gói B: …/… đoạn · Gói C: …/… câu · script: 0 lỗi · docx duyệt: <tên file>
Câu không chắc: <phần câu n — Độ chắc chắn — lý do>
Lỗi đề / ngoại lệ: …
```

---

## 11. LỖI HAY GẶP

- Tin chữ đậm của A/B/C/D trong file Word là đáp án.
- Bỏ sót từ trong `w` (mạo từ, giới từ, từ trong đáp án) → web báo thiếu nghĩa.
- `ex.n` có 4 mục hoặc có đáp án đúng; hoặc chỉ ghi "sai nghĩa".
- Gói A thiếu `q` ở câu điền trong đoạn → gói C không bôi sáng được.
- `hl` chép sai chữ (dấu nháy cong, khác hoa/thường, sửa chính tả của đề) → web bỏ cụm đó.
- `hl` lấy chữ trong **bài đọc** thay vì trong **câu hỏi** (web chỉ bôi sáng trong câu/câu hỏi).
- Làm gói C chỉ vài câu "cho đủ mẫu" thay vì mọi câu.
- Đánh số đoạn sai (tính tiêu đề là đoạn) làm lệch câu "Paragraph n".
- Chọn đồng nghĩa ở bài trái nghĩa; xét nghĩa **ngoài ngữ cảnh**.
- Hiểu `[I]` là "tôi".
- Câu dùng chung bộ phương án vẫn phải giải **riêng từng câu**.
- Nộp JSON bị cắt giữa chừng; nhiều khối mã cho một lượt.

---

## 12. PROMPT MẪU (dán nguyên đoạn này, kèm đề)

> Bạn là giáo viên tiếng Anh THPT giàu kinh nghiệm. Tôi đính kèm đề cương **Unit __ "________"** (Exercise 1–8 và Practice Test) [và đáp án chính thức: có/không]. Hãy làm đúng file hướng dẫn "HUONG_DAN_V4_DU_LIEU_UNIT" tôi gửi kèm.
>
> Làm lần lượt: **G0** liệt kê phần/số câu/lỗi đề và **dừng cho tôi xác nhận**; **G1** tự giải toàn bộ, gửi chuỗi đáp án từng phần; rồi **G2 (gói A)**, **G3 (gói B)**, **G4 (gói C cho MỌI câu)**, mỗi lượt tối đa 12 câu, chỉ trả JSON trong **một** khối mã, đúng khuôn mục 4–6; **G5** chạy script kiểm tra nếu chạy được code; **G5B** tạo file **.docx đọc duyệt** (lời giải chữ + lời giải trực quan) theo mục 8B và gửi tôi **từng phần** để tôi duyệt trước; **G6** báo cáo cuối theo mục 10. Chỉ đưa JSON cho tôi nạp khi tôi đã duyệt.
>
> **Bảng màu docx: số __ (1–6; bỏ trống = 1).** Trước khi viết, đọc mục 7B và 7C và viết **siêu chi tiết, cặn kẽ, đúng trọng tâm, không thừa chữ nào**, độ chi tiết tối thiểu bằng 11 mẫu vàng; mỗi đáp án sai phải có lý do cụ thể; lời giải trực quan phải làm cho **mọi** câu. Chạy script và sửa hết ✗ lẫn ⚠.
>
> Không bỏ câu, không rút gọn bằng "…", không sửa lỗi của đề (ghi vào `ex.t`), không bịa nguồn. Câu không chắc ghi **Độ chắc chắn**.
>
> Bắt đầu bằng G0.

---

## 13. GHI CHÚ KỸ THUẬT (cho người phát triển web, AI làm dữ liệu có thể bỏ qua)

- Khuôn gói A lấy từ `ENR_RULES`, `norm()`, `process()` của khối `unit-import`; kiểm tra "thiếu nghĩa từ" cho phép lệch ≤ max(2, 12 %) số từ. Lời giải chữ `ex` được web đổi thành HTML (`UIMPC.exHtml`) nên AI **không viết HTML**.
- Khuôn gói C lấy từ `RULES`, `TYPE_RULES`, `normalize()` của khối `vz-gen` (có `locate` để so khớp `hl` với câu; cụm không khớp bị bỏ kèm cảnh báo; `PART=45`).
- Gói B: cấu trúc `psent/pwd/pvi` lấy từ `passageAll()`; **chưa có ô dán JSON riêng** cho gói B (chỉ có tạo bằng AI trên web / "Bù đoạn văn").
- Dạng của `vz-gen` được suy ra bằng `SIDTYPE[CANON(sid)]` (`u<N>pt` → coi như giới từ); với Practice Test hỗn hợp (đọc hiểu, sắp xếp…) quy tắc theo dạng ở mục 6.2 của file này **thay thế** gợi ý tự động của web, nên web có thể cần mở rộng `kindOf` để nhận dạng từng nhóm câu của `u<N>pt` — **chưa kiểm chứng**.
