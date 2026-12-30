;; Fixed bounded CRC32 diagnostic. No host imports, one fixed-size page.
(module
 (memory (export "memory") 1 1)
 (func (export "crc32") (param $n i32) (result i32)
   (local $i i32) (local $j i32) (local $crc i32)
   (if (i32.gt_u (local.get $n) (i32.const 4096)) (then unreachable))
   (local.set $crc (i32.const -1))
   (block $done
    (loop $bytes
      (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $crc (i32.xor (local.get $crc) (i32.load8_u (local.get $i))))
      (local.set $j (i32.const 0))
      (block $bitsdone
       (loop $bits
        (br_if $bitsdone (i32.ge_u (local.get $j) (i32.const 8)))
        (local.set $crc (i32.xor
          (i32.shr_u (local.get $crc) (i32.const 1))
          (i32.and (i32.const 0xedb88320) (i32.sub (i32.const 0) (i32.and (local.get $crc) (i32.const 1))))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $bits)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $bytes)))
   (i32.xor (local.get $crc) (i32.const -1))))
