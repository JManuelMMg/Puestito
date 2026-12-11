import 'package:bagisto_flutter/features/account/presentation/bloc/add_review_bloc.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('SubmitReview includes attachments in props', () {
    final a = SubmitReview(
      productId: '1',
      title: 't',
      comment: 'c',
      rating: 5,
      guestName: 'n',
      attachmentPaths: ['/a.png'],
    );
    const b = SubmitReview(
      productId: '1',
      title: 't',
      comment: 'c',
      rating: 5,
      guestName: 'n',
    );

    expect(a.attachmentPaths!.single, '/a.png');
    expect(b.attachmentPaths, isNull);
    expect(a == b, isFalse);
  });
}
