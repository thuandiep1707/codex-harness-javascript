# Page templates

Every chapter file starts with front matter. The publisher reads it; other tools ignore it.

```markdown
---
title: Tổng quan
template: concept            # concept | how-to | reference | troubleshooting | status
audience: Developer mới dùng harness
reading-time: 8 phút
applies-to: harness v1.2.0
updated: 2026-12-04
---
```

The publisher prints `audience`, `reading-time`, `applies-to`, and `updated` as a chapter info line under the title.

## concept

```markdown
# <Tên khái niệm hoặc chủ đề>

<Một đoạn: nó là gì và vì sao người đọc cần hiểu.>

## Mục đích
## Cách hoạt động
<Giải thích + sơ đồ.>
## Ví dụ
## Liên quan
- <link tới chương/khái niệm khác>
```

## how-to

```markdown
# <Động từ + mục tiêu, ví dụ "Cài đặt harness">

<Một câu: sau khi làm xong, bạn sẽ có gì.>

## Điều kiện cần
- ...

## Các bước
1. <Một hành động.>
   Kết quả: <điều người đọc thấy>.

## Kiểm tra kết quả
## Lỗi thường gặp
| Triệu chứng | Cách xử lý |
```

## reference

One section per item, same properties in the same order:

```markdown
# <Nhóm tham chiếu, ví dụ "Workflow công khai">

## `<tên>`

Bảng: Thuộc tính của `<tên>`

| Thuộc tính | Giá trị |
| --- | --- |
| Mục đích | |
| Chủ sở hữu (owner) | |
| Đầu vào | |
| Đầu ra | |
| Khi nào được dùng/nạp | |
| File nguồn | |
```

## troubleshooting

```markdown
# Xử lý sự cố

## <Triệu chứng như người dùng thấy>

**Nguyên nhân:** ...
**Cách xử lý:**
1. ...
```

## status

```markdown
# Trạng thái và roadmap

Bảng: Hạng mục đang phát triển

| Hạng mục | Trạng thái | Ghi chú |
| --- | --- | --- |
```

Status values: `Đã có`, `Đang làm`, `Dự kiến`, `Giới hạn đã biết`.
