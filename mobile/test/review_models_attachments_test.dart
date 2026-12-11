import 'package:puestito/features/account/data/models/account_models.dart'
    as account;
import 'package:puestito/features/account/data/models/review_attachment.dart';
import 'package:puestito/features/category/data/models/product_model.dart'
    as category;
import 'package:flutter_test/flutter_test.dart';

const _raw =
    '[{"type":"image","url":"https://x.test/p.webp"},{"type":"video","url":"https://x.test/v.mp4"}]';

void main() {
  test('account ProductReview parses attachments', () {
    final review = account.ProductReview.fromJson({
      'id': '/api/shop/reviews/1',
      'name': 'Ann',
      'title': 'Nice',
      'rating': 5,
      'comment': 'Good',
      'attachments': _raw,
    });

    expect(review.attachments, hasLength(2));
    expect(review.attachments.last.type, ReviewAttachmentType.video);
  });

  test('account ProductReview defaults to no attachments', () {
    final review = account.ProductReview.fromJson({
      'name': 'Ann',
      'title': 'Nice',
      'rating': 5,
      'comment': 'Good',
    });

    expect(review.attachments, isEmpty);
    expect(
      const account.ProductReview(
        name: 'a',
        title: 'b',
        rating: 1,
        comment: 'c',
      ).attachments,
      isEmpty,
    );
  });

  test('category ProductReview parses attachments', () {
    final review = category.ProductReview.fromJson({
      'id': '1',
      'rating': 4,
      'attachments': _raw,
    });

    expect(review.attachments.map((a) => a.url), [
      'https://x.test/p.webp',
      'https://x.test/v.mp4',
    ]);
  });

}
