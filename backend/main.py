# main.py terminal chat for testing the gym agent (type "exit" to quit)
from agent import ask_agent

if __name__ == "__main__":
    while True:
        owner_message = input("Aap: ").strip()
        if owner_message.lower() in ("exit", "quit", "bye"):
            print("Bye!")
            break
        if not owner_message:
            continue
        print("AI:", ask_agent(owner_message))