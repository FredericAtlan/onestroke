use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotMember = 2,
    NotAllowed = 3,
    BadState = 4,
    TooEarly = 5,
    TooLate = 6,
    Quota = 7,
    Full = 8,
    Insufficient = 9,
    Frozen = 10,
    CreditOwed = 11,
    BadLine = 12,
    StaleRound = 13,
    Insolvent = 14,
    NotBetter = 15,
    BadAmount = 16,
    Mismatch = 17,
    Suspended = 18,
    AlreadySet = 19,
    Overflow = 20,
}
