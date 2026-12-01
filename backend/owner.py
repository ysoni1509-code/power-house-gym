# create_owner.py: run once to create the owner login (or to reset a forgotten password)
from getpass import getpass
import auth

phone = input("Owner phone (10 digit): ").strip()
email = input("Owner Gmail: ").strip().lower()
password = getpass("Password (min 8 akshar): ")
if len(password) < auth.MIN_PASSWORD or password != getpass("Password dobara: "):
    print("Password chhota he ya dono alag hain.")
else:
    code = auth.set_owner(phone, email, password)
    print("Owner ban gaya / password set ho gaya.")
    print("\nRECOVERY CODE (kahin likh ke ya photo lekar rakh lo, dobara nahi dikhega):")
    print("   ", code)