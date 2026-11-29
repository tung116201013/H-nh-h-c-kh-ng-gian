# KẾ HOẠCH: KÉO ĐỈNH / ĐIỂM THÌ HÌNH THAY ĐỔI HỢP LÝ (theo nguyên lý GeoGebra)
Dành cho Hydrogen (Gemini). Ngày 29-11-2026. Đối tượng: `Dobai/js/hhkg-math.js`, `hhkg-ui.js`, `hhkg-3d.js`, `hhkg-2d.js`, `hhkg-geogebra.js`.
Gói kèm: `tests/hhkg-drag.test.mjs` (nghiệm thu, 11 test + 5 todo), `reference/hhkg-constraints.proto.js` (bản mẫu đã đạt 11/11, CHỈ phủ ca trong video), `reference/baseline_current_drag.mjs` (tái hiện lỗi hiện tại).

## 0. Tóm tắt
Trong video (chóp S.ABCD, SA ⊥ đáy, đáy hình vuông; bật "Kéo đỉnh trực tiếp", chế độ XY) kéo C hoặc B thì **chỉ đúng đỉnh đó di chuyển**: đáy hết là hình vuông, nhưng dấu góc vuông vẫn còn. Nguyên nhân là mô hình dữ liệu, không phải giao diện: các đỉnh đáy A,B,C,D đều "tự do" và `applyVertexMove` âm thầm xóa ràng buộc của đỉnh phụ thuộc. Cần chuyển sang mô hình của GeoGebra: **hình = đồ thị phụ thuộc (đỉnh tự do → đỉnh phụ thuộc); kéo = đổi đỉnh tự do rồi tính lại theo thứ tự xây dựng**; kèm suy luận ràng buộc cho cảnh do AI tạo (tọa độ thô), quy tắc kéo cho từng loại đỉnh, và "kéo ngược" cho đỉnh phụ thuộc.

## 1. Hiện trạng (đã đo bằng mã thật — chạy `reference/baseline_current_drag.mjs`)
| Thao tác (XY) | Kết quả hiện tại |
|---|---|
| Kéo C → (-2.75,-0.5) | BC=3,78, CD=2,30 (đáy hết vuông); 3 dấu góc vuông vẫn khai báo |
| Kéo B → (-0.75,2.5) | AB=3,51 và cos(DAB)=1,00 (góc suy biến) |
| Kéo S ngang → (1.5,1.5) | `def` "thẳng đứng trên A" **bị xóa âm thầm**; cos(SAB)=0,62 mà vẫn khai báo SA ⊥ AB |
| Kéo O (tâm, phụ thuộc) | `def` tâm **bị xóa âm thầm**, O không còn là tâm |

Nguyên nhân gốc (kèm vị trí mã):
- **R1 — đáy không có ràng buộc hình dạng.** Template chỉ gắn def cho S/O/H (`hhkg-math.js` ~1219–1640: `above`, `centroid`, `midpoint`…); A,B,C,D không có def. Cảnh AI trả về là tọa độ thô; `refineAiGeometryPayload` (`hhkg-geogebra.js:1204`) chỉ chạy `constructions`, không suy luận hình vuông/chữ nhật/tâm/chiều cao.
- **R2 — `applyVertexMove` (`hhkg-math.js:1079`)**: đỉnh có def khác `lerp/ratio/above-dz` bị `delete v.def` khi kéo; `above` kéo ngang cũng bị xóa def. Người dùng không hay biết.
- **R3 — dấu hiển thị không được kiểm tra lại** (`rightAngles`, số đo, đánh dấu) nên hiện sai sự thật.
- **R4 — `recomputeSceneDependencies` (`:845`)** lặp cố định ≤ 6 lượt (không sắp thứ tự, không phát hiện vòng), mỗi lần `structuredClone` + `normalizeSceneSpec` → chậm nếu đưa vào vòng lặp giải; chưa có "kéo ngược".
- **Đường vào:** 3D `hhkg-3d.js:509–532` kẹp [-6,6]×[-6,6]×[-2,6], làm tròn bậc 0,25 (hoặc 0,05), phát tối đa ~30 Hz (85 ms khi GL phần mềm) → `handleCanvasVertexDrag` (`hhkg-ui.js:1236`) → `applyVertexMove`. 2D (`hhkg-2d.js:351–409`) đi chung `onVertexDrag`. Mặt phẳng kéo XY = mặt ngang qua đỉnh; chế độ Z/Shift = mặt đứng hướng camera.

## 2. Nguyên lý GeoGebra cần mượn
(Mô tả mức khái niệm theo hiểu biết về kiến trúc và hành vi của GeoGebra — **chưa đối chiếu mã nguồn trong phiên này vì không có mạng**; Gemini hãy đối chiếu với GeoGebra Manual / `org.geogebra.common.kernel` trước khi chốt chi tiết.)
1. **Đồ thị phụ thuộc / Construction Protocol.** Mỗi đối tượng là đầu ra của một thuật toán có đầu vào; đối tượng không có đầu vào là *tự do*. Mọi thay đổi lan theo thứ tự xây dựng ("update cascade"), không lặp mò.
2. **Chỉ kéo trực tiếp đối tượng tự do.** Kéo điểm tự do trong 3D: di chuyển trong mặt phẳng song song xOy qua điểm; đổi độ cao bằng thao tác riêng (trùng chế độ XY/Z đang có).
3. **Điểm trên đối tượng (đường/đoạn/đường tròn/miền) có tham số đường đi**; kéo = chiếu con trỏ lên đối tượng, giữ trong miền hợp lệ. (App đã có cho `lerp/ratio`.)
4. **Đối tượng phụ thuộc không kéo trực tiếp.** Một số loại (đa giác, đoạn, vectơ…) khi bị kéo sẽ dịch các điểm cha tự do. Đa giác đều `Polygon(A,B,n)` chỉ có A,B tự do, các đỉnh còn lại là đầu ra → hình luôn đều.
5. **Suy biến → "không xác định".** Khi đầu vào suy biến (3 điểm thẳng hàng, giao song song) đối tượng ẩn/không xác định và hiện lại khi hợp lệ; không sinh NaN.
6. **Liên tục khi giao có nhiều nghiệm** (giao 2 đường tròn / đường–mặt cầu): giữ nghiệm gần nghiệm cũ, không nhảy nhánh (GeoGebra có tuỳ chọn *Continuity* — cần xác minh).
7. **Redefine tường minh.** Muốn biến điểm phụ thuộc thành tự do phải làm chủ động, không xảy ra ngầm khi kéo.

**Mở rộng so với GeoGebra (có chủ ý):** GeoGebra chỉ tính xuôi. Học sinh trong app sẽ kéo *bất kỳ* đỉnh nào, nên thêm **"kéo ngược"**: khi kéo đỉnh phụ thuộc, tìm tham số của tổ tiên tự do sao cho đỉnh đó tới gần con trỏ nhất. Có công tắc chế độ `'smart'` (mặc định) / `'geogebra'` (chặn + gợi ý đỉnh cha).

## 3. Thiết kế mục tiêu (6 mảnh)
| # | Mảnh | Việc |
|---|---|---|
| L1 | Phân loại + đồ thị | `analyzeVertexRoles`: free / path / dependent, cha trực tiếp, tổ tiên tự do, số hậu duệ. Thứ tự topo thay cho lặp 6 lượt; phát hiện vòng. |
| L2 | Def hình dạng mới | `rotInPlane` (quay-co giãn trong mặt phẳng), `regularPoly`, `perpAt` (đặt vuông góc, độ dài tham số), dùng lại `parallelogram`, `offset`, `above`, `centroid`, `frustumTop`. |
| L3 | Suy luận từ cảnh thô | `inferConstructionFromScene`: nhận dạng vuông/chữ nhật/thoi/bình hành/đều/vuông-cân, chóp (S trên A hoặc trên tâm), tâm, trung điểm, lăng trụ tịnh tiến; có dung sai và **tự kiểm** (dựng lại phải trùng ban đầu, không thì bỏ). |
| L4 | Thuật toán kéo | Theo loại đỉnh (§4.3); kéo ngược Gauss–Newton có giảm chấn (§4.4); không âm thầm xóa def. |
| L5 | Dấu hiển thị | `evaluateRightAngles` (và tương tự cho góc bằng, song song, độ dài): còn đúng thì giữ; sai thì ẩn dấu và hiện số đo thật. |
| L6 | UX | Công tắc "Giữ hình dạng" (mặc định bật) / "Kéo tự do"; nút "Gỡ ràng buộc" tường minh; thông báo + làm sáng đỉnh cha khi bị chặn; một mục Undo cho cả lượt kéo (đã có `_dragPushedHistory`). |

## 4. Thuật toán chi tiết
### 4.1 Đồ thị và cập nhật
- Cha của đỉnh = mọi khóa tham chiếu trong `def` (`a,b,c,d,p,p1..p3,d1,d2,ref,base,baseFrom,baseTo,center,bottom,baseCenter,topCenter,pts[]`).
- Xếp topo (Kahn); còn thừa = có vòng → báo lỗi, giữ vị trí cũ, không lặp vô hạn.
- `compile(scene)` → mảng bước `{id, evalFn}` theo thứ tự; `evaluate(posOfFree)` **không** clone/normalize. Phiên kéo biên dịch **một lần** lúc bắt đầu rồi tái dùng (xem §5 `beginVertexDrag`).
- `descendants(id)` = số đỉnh có `id` làm tổ tiên (dùng chọn neo, §4.4).

### 4.2 Công thức def mới (mặt phẳng ngang trước, tổng quát sau)
- `rotInPlane {a,b,angleDeg,k}`: `P = a + k·Rn(angleDeg)(b − a)`, `Rn(θ)v = v·cosθ + (n×v)·sinθ + n(n·v)(1−cosθ)`. Hình vuông ABCD (A,B tự do): `D = rotInPlane(a:A,b:B,angleDeg:±90,k:1)`, `C = parallelogram(a:B,b:A,c:D)` (= B + D − A). Chữ nhật: `k = |AD|/|AB|` (tham số kéo được dọc đường vuông góc, như `lerp`). Tam giác đều: `C = rotInPlane(A,B,±60,1)`; vuông cân tại A: `±90,1`.
- `regularPoly {a,b,sides:n,index:i}`: tâm `Oc = midpoint(AB) + u⊥·|AB|/(2·tan(π/n))` với `u⊥ = Rn(±90)(B−A)/|B−A|`; đỉnh i = `Oc + Rn(2πi/n)(A − Oc)`.
- Mặt phẳng tổng quát: lưu pháp tuyến bằng 3 đỉnh **tự do** xác định mặt phẳng (không dùng đỉnh phụ thuộc làm tham chiếu để tránh vòng). Bước đầu (P1) chỉ làm mặt ngang.
- **Nhớ cập nhật `sanitizeDef`** (`hhkg-math.js`): nó chỉ giữ các khóa trong danh sách trắng (`strKeys`, `numKeys`) — khóa mới nào không thêm vào sẽ bị xóa mất khi `normalizeSceneSpec`. Cũng cập nhật `describeVertexConstraint`, xuất GeoGebra, và bộ lọc đỉnh tham chiếu treo.

### 4.3 Quy tắc kéo theo loại đỉnh
| Loại | XY | Z |
|---|---|---|
| **Tự do** (không def) | đặt x,y; tính lại hậu duệ | đặt z (nếu thuộc đa giác bị ràng buộc nằm ngang: chặn + thông báo ở P1; P2 nâng cả nhóm) |
| **Path** (`lerp/ratio`) | chiếu lên đường đi, kẹp [0.02,0.98] (đã có) | như XY |
| **`above`** (S trên A) | **CHẶN** (không xóa def): "S nằm thẳng đứng trên A — kéo Z để đổi chiều cao, hoặc kéo A"; làm sáng A | đổi `dz` |
| **Phụ thuộc khác** (C của hình vuông, O…) | **kéo ngược** §4.4 | chặn + gợi ý đỉnh cha |
Mọi trường hợp: không NaN/Infinity; sau khi đặt, kiểm tra suy biến (cạnh < 0,1 → kẹp về 0,1, trạng thái `'clamped'`).

### 4.4 Kéo ngược (đỉnh phụ thuộc)
Mục tiêu: tìm tham số θ (x,y của một số đỉnh tự do tổ tiên) tối thiểu hoá `|f_v(θ) − T|² + λ|θ − θ₀|²` với `f_v` là vị trí đỉnh v sau khi tính lại.
1. `F = freeAncestors(v)`; sắp **tăng dần theo số hậu duệ** (đỉnh ít ảnh hưởng nhất được dịch trước, đỉnh nhiều hậu duệ như A làm neo).
2. Lặp `take = 1..|F|`: chỉ cho `F[0..take)` di chuyển; Gauss–Newton giảm chấn (λ≈1e-3, Jacobian số bước h≈0,01, ≤25 vòng, dò bước giảm đôi 6 lần, dừng khi `cost<1e-6`). Nếu `√cost < 0,05` (hoặc ≤ nửa bước lưới khi đang bắt lưới) → nhận; hết `take` mà chưa tới thì nhận nghiệm gần nhất, trạng thái `'clamped'`.
3. **Khởi động nóng** từ θ của khung trước (phiên kéo) → hội tụ 1–3 vòng, giữ liên tục.
4. **Chống lật nhánh:** theo dõi dấu của `n·((B−A)×(D−A))` (hướng đa giác); nếu đổi dấu giữa hai khung thì từ chối bước và giảm bước.
5. Kẹp hộp [-6,6]×[-6,6]×[-2,6] **sau** khi giải (không kẹp con trỏ trước khi giải, vì kẹp làm méo hướng).
Ví dụ video: kéo C của hình vuông, neo A, chỉ B dịch: `C = A + (I + R90)(B − A)` là tuyến tính theo B và `(I+R90)` khả nghịch → luôn đạt đúng con trỏ.

### 4.5 Suy luận ràng buộc từ cảnh thô (chạy sau `refineAiGeometryPayload`, khi mở cảnh đã lưu, khi người dùng dựng tay)
Dung sai mặc định 1e-3 (tọa độ đã làm tròn 4 chữ số). Theo thứ tự, mỗi luật tự kiểm rồi mới nhận:
1. **Thẳng đứng trên**: đỉnh P (chưa có def) cùng (x,y) với đỉnh Q thấp hơn (Q tự do, không phải tâm/hình chiếu) → `P.def = above(Q, dz)`.
2. **Mặt 4 đỉnh nằm ngang** có `A+C≈B+D` và `AB·AD≈0` → vuông (k=1) hoặc chữ nhật (k=|AD|/|AB|); chọn A = đỉnh đang là `base` của `above` (nếu không có thì đỉnh đầu mặt); `D=rotInPlane`, `C=parallelogram`. Nếu chỉ `A+C≈B+D` → bình hành (chỉ `C=parallelogram`); nếu 4 cạnh bằng nhau và đồng phẳng → thoi (`rotInPlane` góc tham số).
3. **Tâm**: đỉnh tự do trùng trọng tâm một mặt → `centroid`; trùng trung điểm cạnh → `midpoint`.
4. **Lăng trụ**: cặp đỉnh trên–dưới có cùng vectơ → `offset` (hoặc `above` nếu thẳng đứng).
5. **Chóp đều**: S nằm trên trục qua tâm đa giác đều → `above(O)`.
6. **Chân đường cao / hình chiếu** → `footPlane/footLine` khi trùng hình chiếu tính được.
Không khớp thì **không suy luận** (đỉnh giữ tự do). Mọi def suy luận ghi cờ `inferred:true` để người dùng gỡ được và để không xung đột với def do AI khai báo (`constructions` luôn thắng).

### 4.6 Đồng bộ dấu hiển thị
Sau mỗi lượt kéo: tính lại cos của các `rightAngles`, độ dài bằng nhau, song song… Hợp lệ (|cos| ≤ 0,02) → vẽ dấu; sai → ẩn dấu và hiện số đo thật; mặt khai báo đồng phẳng nhưng lệch > 0,02 → viền cảnh báo hoặc áp ràng buộc mặt phẳng.

### 4.7 Liên tục khi có nhiều nghiệm (P3)
Giao đường tròn/mặt cầu: tính cả hai nghiệm, chọn nghiệm gần nghiệm khung trước nhất; lưu chỉ số nhánh trong phiên kéo.

## 5. Hợp đồng API (module mới `Dobai/js/hhkg-constraints.js`, hàm thuần, không đụng DOM)
```js
analyzeVertexRoles(scene) -> Map(id -> { kind:'free'|'path'|'dependent', constraint:string|null, parents:string[], freeAncestors:string[], descendants:number })
inferConstructionFromScene(scene, {tol=1e-3}) -> scene      // chỉ thêm def, giữ nguyên vị trí (sai lệch ≤ 5e-3), không sửa đầu vào
applyVertexDrag(scene, vid, target, {axis:'xy'|'z', mode:'smart'|'geogebra'})
   -> { scene, status:'ok'|'clamped'|'blocked', message?:string, highlight?:string[], movedParents?:string[], residual?:number }
evaluateRightAngles(scene, tol=0.02) -> [{ vertex,p1,p2, valid:boolean, cos:number }]
// tối ưu cho 30 Hz (khuyến nghị, không bắt buộc cho test):
beginVertexDrag(scene, vid, opts) -> { move(target) -> result, end() -> scene }   // biên dịch đồ thị 1 lần, khởi động nóng
```
Quy ước: đầu vào không bị sửa; kết quả luôn là cảnh đã `normalizeSceneSpec`; `blocked` thì `scene` y hệt đầu vào.

## 6. Tích hợp vào mã hiện có
1. `hhkg-ui.js:1245` (`handleCanvasVertexDrag`): thay `applyVertexMove` bằng `applyVertexDrag` (hoặc phiên `beginVertexDrag`/`move`); `status:'blocked'` → `setNotice(message)` + `setBothHighlight(highlight)` và **không** `pushHistory`; `clamped` → thông báo nhẹ. `handleCanvasVertexDragEnd` giữ.
2. `hhkg-math.js:1079` `applyVertexMove`: giữ cho tương thích nhưng **bỏ `delete v.def`** ngầm; chuyển sang `applyVertexDrag` nội bộ hoặc đổi tên.
3. `hhkg-geogebra.js:1204` `refineAiGeometryPayload` và `applySolvedResult` (`hhkg-ui.js`): gọi `inferConstructionFromScene` sau khi áp `constructions`. Không đổi schema JSON của AI (Worker/chat không phải sửa).
4. Mở cảnh đã lưu (`dc:hhkg:saved`) và `normalizeSceneSpec`: không làm mất def mới; cảnh cũ không có cờ vẫn chạy (migration = suy luận lại khi mở).
5. Template (`buildGrade11CustomSolid`, `TEMPLATES` ~`:1204–2005`): sinh đáy bằng def mới (A,B tự do, phần còn lại phụ thuộc) để không cần suy luận.
6. `handleCanvasPlacePoint` (đặt điểm): điểm mới vẫn tự do.
7. UI: công tắc "Giữ hình dạng", nút "Gỡ ràng buộc" cho đỉnh đang chọn, hiển thị biểu tượng khóa + nét đứt tới đỉnh cha; mô tả ràng buộc đã có ở `describeVertexConstraint`.
8. 2D (`hhkg-2d.js:351–409`) dùng chung `onVertexDrag` → tự hưởng; kiểm tra phép chiếu 2D không phát `z` lệch.

## 7. Lộ trình
| Giai đoạn | Nội dung | Xong khi |
|---|---|---|
| **P0** | Chạy baseline + test (7 test đỏ); thêm module rỗng đúng chữ ký | test chạy được, đỏ đúng chỗ |
| **P1** | L1 + `rotInPlane` mặt ngang + L3 (luật 1–3) + quy tắc kéo (4.3) + kéo ngược (4.4) + L5 + nối UI (§6.1–6.3) | T1–T11 xanh; ca video chạy đúng trên điện thoại |
| **P2** | Lăng trụ (`offset`), chóp đều/đa giác đều, tam giác đều/cân/vuông, mặt không ngang, nâng cả nhóm theo Z, nút Gỡ ràng buộc, template dùng def mới | 3 todo P2 thành test xanh |
| **P3** | Giao có nhiều nghiệm (liên tục), thiết diện kéo điểm, mặt cầu/đường tròn | 2 todo P3 xanh |
| **P4** | Tối ưu (biên dịch DAG, bỏ `structuredClone` trong vòng giải), snap thông minh (điểm đặc biệt, góc 15°/45°), thông báo/hướng dẫn | ≤ 4 ms/lượt trên cảnh 30 đỉnh |

## 8. Nghiệm thu và bản mẫu
- Chạy: `HHKG_CONSTRAINTS=./Dobai/js/hhkg-constraints.js node --test tests/hhkg-drag.test.mjs`. Cùng bộ test, **bản mẫu đạt 11/11 (≈4–5 ms/lượt); hành vi hiện tại đỏ 7/11** (T1,T3,T4,T5,T6,T7,T8).
- Bản mẫu (`reference/hhkg-constraints.proto.js`) **chỉ** phủ: đáy hình vuông/chữ nhật NẰM NGANG, S trên A, tâm O. Nó dùng `structuredClone` trong vòng giải, bỏ sót mặt phẳng tổng quát, `regularPoly`, liên tục nhiều nghiệm, và chống lật nhánh chỉ ở mức sơ khai. **Đây là bằng chứng thiết kế khả thi, không phải mã để sao chép.**
- Test ghi `test.todo` cho P2/P3; biến chúng thành test thật khi làm.

## 9. Ràng buộc dự án (giữ nguyên)
- KHÔNG sửa `api-worker.js`, không thêm route server; AI giải đi qua khung chat AI có sẵn (cầu nối `window.__hhkgAsk`), JSON hhkg **không đổi schema**.
- Không thêm thư viện; hhkg.js được đóng gói bằng `build/build_bundle.mjs` (xem gói bàn giao v2), Three.js tự host ở `/three-vendor.js`.
- Giữ tên: `askGeometryAI`, `applyFollowupPatch`, `HHKG.applySolve/applyPatch`, `window.__hhkgAsk`.
- Không âm thầm xóa `def`; mọi thay đổi ràng buộc phải do người dùng chủ động.

## 10. Câu hỏi mở (Hydrogen cần chốt)
1. **Quy ước mặt phẳng**: `computeCrossSection` dùng `nx·x+ny·y+nz·z = d` còn `planeFrom3Points` dùng `+d = 0` — thống nhất một quy ước trước khi thêm ràng buộc theo mặt phẳng.
2. Kéo Z một đỉnh đáy của đa giác bị ràng buộc nằm ngang: chặn (P1) hay nâng cả đáy cùng hậu duệ (đề xuất P2)?
3. Mặc định chế độ kéo ngược `'smart'` hay `'geogebra'` cho lớp học? (đề xuất `smart`, có nút chuyển.)
4. Có lưu cờ `inferred` vào JSON lưu cảnh hay suy luận lại mỗi lần mở? (đề xuất lưu để người dùng gỡ được và ổn định.)
