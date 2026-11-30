"""
Script to generate a passphrase from a list of 7776 words
The number of words that must be in the passphrase must be provided on the command line

The script resembles a diceware passphrase generator (https://www.eff.org/dice)

Some food for thought:
Number of words            Combinations              Crack time (1,000,000,000 guesses per second)  
3                                 470,184,984,576          8 minutes
4                           3,656,158,440,062,976         42 days
5                      28,430,288,029,929,701,376        901 years 
6                 221,073,919,720,733,357,899,776     70,102 centuries
"""

import secrets
import sys
from pathlib import Path

def create_passphrase(i_words):
    # 1. Get the folder containing the current script
    script_dir = Path(__file__).resolve().parent

    # 2. Reference a file sitting in the exact same folder as the script
    wordlist = script_dir.joinpath("wordlist-german.txt")
   
    with open (wordlist, "r", encoding="utf-8") as file:
        content = [line.strip() for line in file]

    words=[]
    while len(words) < i_words:
        word = secrets.choice(content)

        #it is unlikely that a words is picked more than once
        #but you never know
        if not word in words:
            words.append(word)

    passphrase = "-".join(words)
    return passphrase

if(__name__ == "__main__"):
    if len(sys.argv) > 1:
        number_of_words = sys.argv[1]

        try:
            number_of_words = int(number_of_words)
            if number_of_words > 0 and number_of_words <= 10:
                passphrase = create_passphrase(number_of_words)
                print("The dashes in the following passphrase are for readability only.")
                print("They must not be included in the passphrase for the account.")
                print(f"Your passphrase is:\n{passphrase}")
            else:
                sys.exit(f"The number of words '{number_of_words}' must be between 1 and 10.")    
        except ValueError:
            sys.exit(f"'{number_of_words}' is not a valid integer.")
    else:
        sys.exit("Please provide the number of words.\ne.g. generate_passphrase 2")