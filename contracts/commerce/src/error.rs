use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotAllowed = 2,
    BadState = 3,
    TooEarly = 4,
    TooLate = 5,
    BadTerms = 6,
    Mismatch = 7,
    BadAmount = 8,
}
