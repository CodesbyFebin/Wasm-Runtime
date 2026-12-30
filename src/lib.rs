//! Zero-import deterministic policy kernel. No host authority or network access.
#![cfg_attr(target_arch = "wasm32", no_std)]

#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
const LIMIT: usize = 4096;
static mut INPUT: [u8; LIMIT] = [0; LIMIT];

#[no_mangle]
pub extern "C" fn admit(allowed: i32, requested: i32) -> i32 {
    (requested != 0 && requested & !allowed == 0) as i32
}
#[no_mangle]
pub extern "C" fn approve(q: i32, n: i32, d: i32) -> i32 {
    (q >= 2 && n >= q && d == 1) as i32
}
#[no_mangle]
pub extern "C" fn add(a: i32, b: i32) -> i32 {
    a.wrapping_add(b)
}
/// Strict capability mask: unknown bits, negative masks and unauthenticated
/// requests deny, unlike the historical compatibility entrypoint.
#[no_mangle]
pub extern "C" fn admit_checked(allowed: i32, requested: i32, authenticated: i32) -> i32 {
    (authenticated == 1 && (0..=127).contains(&allowed)
        && (1..=127).contains(&requested) && requested & !allowed == 0) as i32
}
/// Developer diagnostic only. CRC32 is not a cryptographic receipt.
#[no_mangle]
pub extern "C" fn input_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(INPUT).cast::<u8>()
}
#[no_mangle]
pub extern "C" fn input_limit() -> i32 { LIMIT as i32 }
#[no_mangle]
pub extern "C" fn crc32(n: u32) -> u32 {
    if n as usize > LIMIT {
        #[cfg(target_arch = "wasm32")]
        core::arch::wasm32::unreachable();
        #[cfg(not(target_arch = "wasm32"))]
        return 0;
    }
    let mut c = !0u32;
    let ptr = input_ptr();
    for i in 0..n as usize {
        c ^= unsafe { ptr.add(i).read() } as u32;
        for _ in 0..8 {
            c = (c >> 1) ^ (0xedb88320 & 0u32.wrapping_sub(c & 1));
        }
    }
    !c
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn compatibility() { assert_eq!(admit(3, 1),1); assert_eq!(approve(2,2,1),1); assert_eq!(add(i32::MAX,1),i32::MIN); }
    #[test] fn strict_domain() { assert_eq!(admit_checked(-1,1,1),0); assert_eq!(admit_checked(127,128,1),0); assert_eq!(admit_checked(127,1,0),0); assert_eq!(admit_checked(3,2,1),1); }
    #[test] fn crc_reference() { unsafe {core::ptr::copy_nonoverlapping(b"123456789".as_ptr(),input_ptr(),9)}; assert_eq!(crc32(9),0xcbf43926); assert_eq!(crc32(0),0); }
}
