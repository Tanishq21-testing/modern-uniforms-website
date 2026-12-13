// Masks are traced in the native 1448 × 1086 studio photos. The right view
// mirrors the rendered side photo and mask together.
export const VARSITY_PHOTO_ZONES = ['body', 'sleeves', 'rib', 'lining', 'pockets', 'buttons'] as const;
type PhotoZone = typeof VARSITY_PHOTO_ZONES[number];
type MaskView = 'front' | 'back' | 'side';
type ZonePaths = Partial<Record<Exclude<PhotoZone, 'body'>, string[]>>;

const sidePaths: ZonePaths = {
  sleeves: [
    'M 345 333 C 397 221 456 187 511 187 C 574 185 608 270 614 355 C 615 424 607 494 593 550 C 582 590 565 619 548 644 C 545 657 557 667 555 689 C 556 719 546 738 535 759 C 538 779 554 796 554 819 C 555 843 535 860 531 877 C 535 894 553 908 554 933 C 557 954 549 970 539 983 L 562 1095 H 320 V 333 Z',
    'M 1005 237 C 1026 289 1012 336 996 371 C 986 397 983 431 981 468 C 979 508 977 552 977 594 C 980 635 981 683 981 727 C 981 776 991 814 994 850 C 996 868 995 879 992 891 L 1017 1037 H 1201 V 237 Z',
  ],
  lining: [
    'M 743 87 C 775 91 811 106 842 133 C 841 147 836 169 826 183 L 810 185 C 786 142 763 110 743 87 Z',
  ],
  rib: [
    'M 612 86 C 634 58 642 23 655 -5 H 855 L 860 115 C 867 129 875 144 880 164 C 883 175 868 181 851 183 L 832 183 C 837 169 839 151 842 133 C 814 110 779 92 749 88 C 773 115 797 148 813 183 C 777 179 747 171 713 154 C 676 136 645 109 612 86 Z',
    'M 556 912 C 584 918 618 920 650 920 C 683 920 712 918 746 920 C 773 920 795 916 821 916 L 817 1026 H 531 L 541 975 C 550 958 556 940 556 912 Z',
    'M 933 907 C 950 905 970 900 987 890 C 979 922 983 944 989 971 L 1002 1005 L 933 1010 Z',
    'M 402 996 C 417 984 437 979 460 973 C 482 967 512 960 535 960 C 541 966 539 972 545 978 L 568 1098 H 415 Z',
    'M 1032 952 C 1049 936 1072 930 1091 923 C 1110 917 1134 907 1148 906 L 1179 1009 L 1060 1037 Z',
  ],
  pockets: [
    'M 690 598 L 718 607 L 651 823 L 619 813 Z',
    'M 971 588 Q 971 584 974 582 L 981 639 L 978 650 Z',
  ],
  buttons: [
    'M 835 198 a 7 12 0 1 0 0 24 a 7 12 0 1 0 0 -24 Z',
    'M 871 354 a 8 12 0 1 0 0 24 a 8 12 0 1 0 0 -24 Z',
    'M 882 515 a 8 12 0 1 0 0 24 a 8 12 0 1 0 0 -24 Z',
    'M 888 673 a 8 12 0 1 0 0 24 a 8 12 0 1 0 0 -24 Z',
    'M 891 834 a 9 12 0 1 0 0 24 a 9 12 0 1 0 0 -24 Z',
    'M 889 925 a 8 12 0 1 0 0 24 a 8 12 0 1 0 0 -24 Z',
    'M 888 973 a 8 12 0 1 0 0 23 a 8 12 0 1 0 0 -23 Z',
  ],
};

const frontPaths: ZonePaths = {
  sleeves: [
    'M 150 184 H 377 C 380 219 391 261 402 299 C 414 343 439 409 451 443 C 452 464 443 484 444 507 C 447 544 437 584 429 614 C 425 639 418 654 417 676 C 414 752 410 834 420 901 L 414 1086 H 150 Z',
    'M 1298 183 H 1070 C 1068 226 1057 267 1044 311 C 1031 355 1015 399 999 439 C 996 466 1005 485 1002 511 C 1001 545 1012 589 1020 618 C 1026 645 1032 663 1033 682 C 1034 755 1035 837 1029 901 L 1035 1086 H 1298 Z',
  ],
  rib: [
    'M 570 103 C 584 87 596 78 605 55 C 612 30 628 15 654 13 C 696 8 756 7 802 13 C 830 16 843 38 849 59 C 856 81 870 88 875 106 C 875 146 851 165 815 177 C 785 184 751 186 723 185 C 690 187 659 184 634 177 C 597 166 573 143 570 103 Z',
    'M 438 922 C 461 929 486 930 510 931 C 538 933 563 932 584 934 C 604 936 617 935 637 935 L 635 1044 H 436 Z',
    'M 806 935 C 832 935 850 933 873 934 C 896 933 916 929 943 931 C 970 932 990 928 1009 920 L 1008 1043 H 807 Z',
    'M 196 973 C 216 970 237 958 260 956 C 289 949 321 957 347 968 L 351 1068 H 207 Z',
    'M 1097 970 C 1122 960 1145 955 1173 956 C 1204 955 1224 967 1249 974 L 1242 1069 H 1098 Z',
  ],
  lining: [
    'M 644 82 C 666 80 689 82 701 81 Q 726 63 753 81 C 769 82 789 82 805 81 C 794 104 779 127 766 150 L 746 184 H 704 L 685 150 C 671 126 657 103 644 82 Z',
  ],
  pockets: [
    'M 502 609 L 524 618 L 469 826 L 450 819 Z',
    'M 926 616 L 950 608 L 997 817 L 979 826 Z',
  ],
  buttons: [214, 376, 542, 704, 866, 962, 1013].map(
    (y, i) => `M ${i < 2 || i > 4 ? 725 : 727} ${y - 12} a 12 12 0 1 0 0 24 a 12 12 0 1 0 0 -24 Z`,
  ),
};

const backPaths: ZonePaths = {
  sleeves: [
    'M 149 182 H 380 C 381 221 392 264 404 305 C 416 351 431 398 446 442 C 446 462 444 484 441 510 C 439 549 432 589 425 623 C 419 646 413 665 414 683 C 413 760 416 834 419 905 L 413 1086 H 149 Z',
    'M 1300 181 H 1068 C 1065 225 1054 270 1043 310 C 1030 355 1014 401 1001 438 C 1001 462 1006 489 1008 516 C 1010 551 1014 586 1020 624 C 1026 646 1033 669 1033 690 C 1034 767 1031 850 1031 903 L 1038 1086 H 1300 Z',
  ],
  rib: [
    'M 575 91 C 594 80 600 52 614 31 C 632 8 681 6 722 6 C 768 6 815 10 831 30 C 844 46 848 75 871 93 C 831 98 777 95 725 96 C 670 96 621 96 575 91 Z',
    'M 442 928 C 476 937 534 937 576 935 C 632 938 674 934 722 937 C 771 936 828 938 878 935 C 929 934 977 936 1008 927 L 1007 1055 H 437 Z',
    'M 193 970 C 218 969 234 963 259 964 C 284 961 316 966 346 971 L 349 1071 H 203 Z',
    'M 1096 972 C 1121 966 1146 965 1171 966 C 1199 965 1221 970 1252 973 L 1248 1072 H 1098 Z',
  ],
};

const pathsByView: Record<MaskView, ZonePaths> = { front: frontPaths, back: backPaths, side: sidePaths };
const cache = new Map<MaskView, { width: number; height: number; zones: Uint8Array }>();

export function getVarsityPhotoMask(view: MaskView, width: number, height: number) {
  const cached = cache.get(view);
  if (cached?.width === width && cached.height === height) return cached.zones;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  const zones = new Uint8Array(width * height);
  for (const [zoneIndex, zone] of VARSITY_PHOTO_ZONES.entries()) {
    if (zone === 'body') continue;
    const paths = pathsByView[view][zone];
    if (!paths) continue;
    context.clearRect(0, 0, width, height);
    context.save();
    context.scale(width / 1448, height / 1086);
    for (const path of paths) context.fill(new Path2D(path));
    context.restore();
    const { data } = context.getImageData(0, 0, width, height);
    for (let pixel = 0; pixel < zones.length; pixel++) {
      if (data[pixel * 4 + 3] >= 128) zones[pixel] = zoneIndex;
    }
  }
  cache.set(view, { width, height, zones });
  return zones;
}
