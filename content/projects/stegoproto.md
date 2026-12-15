## Can the file be recovered?

Hiding a file inside an image is only part of the problem. The person extracting it needs a way to check that the recovered data is intact.

## Two parts of the application

The web interface handles file selection and validation. A C++ backend processes the image and embedded file. The extraction flow includes a data integrity check.

## What the check establishes

Integrity and confidentiality answer different questions. A successful integrity check helps confirm that the file survived extraction. It does not establish who can read its contents.
